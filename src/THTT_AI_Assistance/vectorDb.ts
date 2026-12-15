import type { KnowledgeDocument, SearchHit, SourceType, VectorRecord } from "./types";

const DB_NAME = "THTT_AI_VectorDB_v4";
const DB_VERSION = 1;
const DOCS_STORE = "documents";
const VECTORS_STORE = "vectors";
const META_STORE = "meta";

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "can", "to", "of", "in", "for", "on", "with",
  "at", "by", "from", "as", "into", "through", "during", "before", "after",
  "above", "below", "between", "out", "off", "over", "under", "again",
  "further", "then", "once", "here", "there", "when", "where", "why", "how",
  "all", "any", "both", "each", "few", "more", "most", "other", "some",
  "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too",
  "very", "just", "and", "but", "if", "or", "because", "until", "while",
  "about", "against", "i", "me", "my", "we", "our", "you", "your", "he",
  "she", "it", "they", "them", "what", "which", "who", "whom", "this",
  "that", "these", "those", "am", "please", "tell", "give", "want", "need",
  "know", "show", "find", "get", "hi", "hello", "hey",
  "provide", "full", "detail", "details", "detailed", "info", "information", "explain", "overview",
]);

/** Travel-domain synonym & abbreviation expansion for semantic recall */
const SYNONYMS: Record<string, string[]> = {
  ebc: ["everest", "base", "camp"],
  abc: ["annapurna", "base", "camp"],
  trek: ["trekking", "hiking", "trail", "expedition"],
  trekking: ["trek", "hiking", "trail"],
  tour: ["tours", "package", "holiday", "trip", "sightseeing"],
  tours: ["tour", "package", "holiday"],
  price: ["cost", "rate", "fee", "charge", "pricing", "npr", "usd", "inr", "budget"],
  cost: ["price", "rate", "fee", "charge", "pricing"],
  fee: ["price", "cost", "charge", "pricing"],
  duration: ["days", "day", "night", "nights", "long", "itinerary", "time"],
  days: ["duration", "day", "itinerary"],
  book: ["booking", "reserve", "reservation", "apply", "application"],
  booking: ["book", "reserve", "reservation"],
  visa: ["visas", "embassy", "passport", "immigration"],
  permit: ["permits", "work", "employment", "visa"],
  heli: ["helicopter", "chopper", "mountain", "flight"],
  helicopter: ["heli", "chopper"],
  car: ["vehicle", "jeep", "hiace", "bus", "rental", "transport"],
  vehicle: ["car", "jeep", "hiace", "bus", "rental", "transport"],
  flight: ["air", "ticket", "ticketing", "airline", "plane"],
  ticket: ["air", "flight", "ticketing"],
  hotel: ["hotels", "stay", "resort", "accommodation", "room"],
  hotels: ["hotel", "stay", "resort", "accommodation"],
  insurance: ["medical", "coverage", "policy", "safety"],
  contact: ["phone", "email", "whatsapp", "address", "office", "call"],
  ktm: ["kathmandu"],
  pkr: ["pokhara"],
  uae: ["dubai", "emirates"],
  heighlight: ["highlight", "highlights"],
  heighlights: ["highlight", "highlights"],
  highligt: ["highlight", "highlights"],
  hilight: ["highlight", "highlights"],
  itenary: ["itinerary", "itineraries", "roadmap"],
  itenaries: ["itinerary", "itineraries", "roadmap"],
  itenerary: ["itinerary", "itineraries", "roadmap"],
  iteneraries: ["itinerary", "itineraries", "roadmap"],
  advernture: ["adventure"],
};

export function hashContent(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith("ies") && token.length > 4) return token.slice(0, -3) + "y";
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss") && token.length > 3) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string, expandSynonyms = true): string[] {
  const norm = normalizeText(text);
  if (!norm) return [];
  const raw = norm.split(" ");
  const out: string[] = [];

  for (const w of raw) {
    if (!w || (w.length === 1 && !/\d/.test(w)) || STOP_WORDS.has(w)) continue;
    const stemmed = stemToken(w);
    out.push(w);
    if (stemmed !== w) out.push(stemmed);
    if (expandSynonyms && SYNONYMS[w]) {
      for (const syn of SYNONYMS[w]) {
        out.push(syn);
      }
    }
  }
  return out;
}

function buildCharNgrams(text: string): Record<string, number> {
  const clean = normalizeText(text).replace(/\s+/g, "_");
  const counts: Record<string, number> = {};
  if (clean.length < 3) return counts;
  const maxLen = Math.min(clean.length, 1400);
  for (let i = 0; i <= maxLen - 3; i++) {
    const g = clean.slice(i, i + 3);
    counts[g] = (counts[g] || 0) + 1;
  }
  return counts;
}

function vectorNorm(vec: Record<string, number>): number {
  let sum = 0;
  for (const key in vec) {
    const v = vec[key];
    sum += v * v;
  }
  return Math.sqrt(sum);
}

function cosineSimilarity(
  a: Record<string, number>,
  normA: number,
  b: Record<string, number>,
  normB: number
): number {
  if (normA === 0 || normB === 0) return 0;
  let dot = 0;
  for (const key in a) {
    if (b[key] !== undefined) {
      dot += a[key] * b[key];
    }
  }
  return dot / (normA * normB);
}

/**
 * High-speed hybrid Client-Side Vector Database backed by IndexedDB + in-memory index.
 * Supports incremental insert/update/delete diffing and sub-10ms cosine similarity search.
 */
class WebsiteVectorDatabase {
  private docs = new Map<string, KnowledgeDocument>();
  private vectors = new Map<string, VectorRecord>();
  private idf = new Map<string, number>();
  private avgDocLen = 60;
  private lastSyncAt: number | null = null;
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private loaded = false;

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DOCS_STORE)) {
            db.createObjectStore(DOCS_STORE, { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains(VECTORS_STORE)) {
            db.createObjectStore(VECTORS_STORE, { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains(META_STORE)) {
            db.createObjectStore(META_STORE, { keyPath: "key" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async loadFromCache(): Promise<{ count: number; lastSyncAt: number | null }> {
    if (this.loaded) {
      return { count: this.docs.size, lastSyncAt: this.lastSyncAt };
    }
    const db = await this.openDb();
    if (!db) {
      this.loaded = true;
      return { count: 0, lastSyncAt: null };
    }

    try {
      const [docs, vectors, meta] = await Promise.all([
        this.readAllStore<KnowledgeDocument>(db, DOCS_STORE),
        this.readAllStore<VectorRecord>(db, VECTORS_STORE),
        this.readAllStore<{ key: string; value: unknown }>(db, META_STORE),
      ]);

      for (const doc of docs) {
        this.docs.set(doc.id, doc);
      }
      for (const vec of vectors) {
        this.vectors.set(vec.docId, vec);
      }
      const syncMeta = meta.find((m) => m.key === "lastSyncAt");
      if (syncMeta && typeof syncMeta.value === "number") {
        this.lastSyncAt = syncMeta.value;
      }
      this.recomputeIdf();
    } catch {
      // Ignore corrupt cache and allow fresh sync
    }

    this.loaded = true;
    return { count: this.docs.size, lastSyncAt: this.lastSyncAt };
  }

  private readAllStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as T[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  private recomputeIdf(): void {
    const df = new Map<string, number>();
    const N = Math.max(this.docs.size, 1);
    let totalLen = 0;

    for (const doc of this.docs.values()) {
      const tokens = tokenize(
        `${doc.title} ${doc.category} ${doc.keywords.join(" ")} ${doc.content}`,
        false
      );
      totalLen += tokens.length;
      const unique = new Set(tokens);
      for (const t of unique) {
        df.set(t, (df.get(t) || 0) + 1);
      }
    }

    this.avgDocLen = Math.max(totalLen / N, 1);
    this.idf.clear();
    for (const [term, freq] of df.entries()) {
      // Okapi BM25 smoothed IDF (always positive)
      this.idf.set(term, Math.log((N - freq + 0.5) / (freq + 0.5) + 1));
    }
  }

  private buildVectorForDoc(doc: KnowledgeDocument): VectorRecord {
    // Weight title & keywords higher than body content for crisp retrieval
    const weightedText = [
      doc.title,
      doc.title,
      doc.title,
      doc.category,
      doc.keywords.join(" "),
      doc.keywords.join(" "),
      doc.content,
    ].join(" ");

    const tokens = tokenize(weightedText, true);
    const tf: Record<string, number> = {};
    for (const t of tokens) {
      tf[t] = (tf[t] || 0) + 1;
    }

    // Okapi BM25 term weighting with length normalization (k1 = 1.5, b = 0.75)
    const k1 = 1.5;
    const b = 0.75;
    const dl = Math.max(tokens.length, 1);
    const lenNorm = 1 - b + b * (dl / Math.max(this.avgDocLen, 1));

    const termWeights: Record<string, number> = {};
    for (const [term, count] of Object.entries(tf)) {
      const idfVal = this.idf.get(term) ?? 1.5;
      termWeights[term] = ((count * (k1 + 1)) / (count + k1 * lenNorm)) * idfVal;
    }

    const ngramWeights = buildCharNgrams(`${doc.title} ${doc.category} ${doc.keywords.join(" ")} ${doc.content}`);
    return {
      id: `vec_${doc.id}`,
      docId: doc.id,
      termWeights,
      ngramWeights,
      termNorm: vectorNorm(termWeights),
      ngramNorm: vectorNorm(ngramWeights),
    };
  }

  /**
   * Applies incremental changes (insert, update, delete) for the given fetched documents
   * and succeeded sourceTypes. Deleted items from succeeded sources are removed automatically.
   */
  async syncDocuments(
    fetchedDocs: KnowledgeDocument[],
    succeededSourceTypes: Set<SourceType>
  ): Promise<{ added: number; updated: number; deleted: number; unchanged: number }> {
    await this.loadFromCache();

    let added = 0;
    let updated = 0;
    let deleted = 0;
    let unchanged = 0;

    const incomingIds = new Set<string>();
    const changedIds = new Set<string>();
    const deletedIds: string[] = [];

    for (const doc of fetchedDocs) {
      incomingIds.add(doc.id);
      const existing = this.docs.get(doc.id);
      if (!existing) {
        this.docs.set(doc.id, doc);
        changedIds.add(doc.id);
        added++;
      } else if (existing.contentHash !== doc.contentHash) {
        this.docs.set(doc.id, doc);
        changedIds.add(doc.id);
        updated++;
      } else {
        unchanged++;
      }
    }

    // Delete any document belonging to a sourceType that was successfully crawled
    // if it no longer exists on the website
    for (const [id, existing] of this.docs.entries()) {
      if (succeededSourceTypes.has(existing.sourceType) && !incomingIds.has(id)) {
        this.docs.delete(id);
        this.vectors.delete(id);
        deletedIds.push(id);
        deleted++;
      }
    }

    // Recompute IDF & vectors for all docs when changes occurred so IDF weights stay consistent
    if (added > 0 || updated > 0 || deleted > 0 || this.vectors.size !== this.docs.size) {
      this.recomputeIdf();
      for (const [id, doc] of this.docs.entries()) {
        this.vectors.set(id, this.buildVectorForDoc(doc));
        changedIds.add(id);
      }
      await this.persistChanges(Array.from(changedIds), deletedIds);
    }

    if (succeededSourceTypes.size > 0) {
      this.lastSyncAt = Date.now();
      await this.persistMeta("lastSyncAt", this.lastSyncAt);
    }

    return { added, updated, deleted, unchanged };
  }

  private async persistChanges(changedIds: string[], deletedIds: string[]): Promise<void> {
    const db = await this.openDb();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction([DOCS_STORE, VECTORS_STORE], "readwrite");
        const docStore = tx.objectStore(DOCS_STORE);
        const vecStore = tx.objectStore(VECTORS_STORE);

        for (const id of changedIds) {
          const doc = this.docs.get(id);
          const vec = this.vectors.get(id);
          if (doc) docStore.put(doc);
          if (vec) vecStore.put(vec);
        }
        for (const id of deletedIds) {
          docStore.delete(id);
          vecStore.delete(`vec_${id}`);
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async persistMeta(key: string, value: unknown): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(META_STORE, "readwrite");
        tx.objectStore(META_STORE).put({ key, value });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Hybrid vector similarity search (TF-IDF Cosine + Character N-Gram Cosine + Exact Phrase Boost)
   */
  search(query: string, topK = 6, filterSourceTypes?: SourceType[]): SearchHit[] {
    const normQuery = normalizeText(query);
    if (!normQuery || this.docs.size === 0) return [];

    const queryTokens = tokenize(query, true);
    const rawQueryTokens = tokenize(query, false);
    const qTf: Record<string, number> = {};
    for (const t of queryTokens) {
      qTf[t] = (qTf[t] || 0) + 1;
    }

    const qTermVec: Record<string, number> = {};
    for (const [term, count] of Object.entries(qTf)) {
      const idfVal = this.idf.get(term) ?? 1.5;
      qTermVec[term] = (1 + Math.log(count)) * idfVal;
    }
    const qTermNorm = vectorNorm(qTermVec);

    const qNgramVec = buildCharNgrams(query);
    const qNgramNorm = vectorNorm(qNgramVec);

    const hits: SearchHit[] = [];

    for (const [id, doc] of this.docs.entries()) {
      if (filterSourceTypes && !filterSourceTypes.includes(doc.sourceType)) {
        continue;
      }

      const vec = this.vectors.get(id);
      if (!vec) continue;

      const termSim = cosineSimilarity(qTermVec, qTermNorm, vec.termWeights, vec.termNorm);
      const ngramSim = cosineSimilarity(qNgramVec, qNgramNorm, vec.ngramWeights, vec.ngramNorm);

      // Direct BM25 relevance signal normalized across query terms
      let bm25Raw = 0;
      for (const qt of queryTokens) {
        if (vec.termWeights[qt]) {
          bm25Raw += vec.termWeights[qt];
        }
      }
      const bm25Norm =
        queryTokens.length > 0 ? Math.min(bm25Raw / (queryTokens.length * 4.5), 1) : 0;

      // Exact phrase & title match boosts
      const normTitle = normalizeText(doc.title);
      const normContent = normalizeText(doc.content);
      let phraseBoost = 0;

      if (normTitle === normQuery) {
        phraseBoost += 0.45;
      } else if (normTitle.includes(normQuery) && normQuery.length >= 3) {
        phraseBoost += 0.25;
      } else if (normContent.includes(normQuery) && normQuery.length >= 4) {
        phraseBoost += 0.12;
      }

      // Check how many raw query tokens appear in title or keywords vs content (whole-word match)
      const matchedTerms: string[] = [];
      const titleAndKeysWords = new Set(normalizeText(`${doc.title} ${doc.category} ${doc.keywords.join(" ")}`).split(" "));
      const contentWords = new Set(normContent.split(" "));
      let titleMatches = 0;
      for (const qt of rawQueryTokens) {
        if (titleAndKeysWords.has(qt)) {
          titleMatches++;
          matchedTerms.push(qt);
        } else if (contentWords.has(qt)) {
          matchedTerms.push(qt);
        }
      }

      const titleMatchRatio =
        rawQueryTokens.length > 0 ? titleMatches / rawQueryTokens.length : 0;
      const coverageRatio =
        rawQueryTokens.length > 0 ? matchedTerms.length / rawQueryTokens.length : 0;

      const combinedScore =
        termSim * 0.34 +
        bm25Norm * 0.16 +
        ngramSim * 0.21 +
        coverageRatio * 0.11 +
        titleMatchRatio * 0.18 +
        phraseBoost;

      if (combinedScore > 0.05) {
        hits.push({
          doc,
          score: Math.min(combinedScore, 1.5),
          matchedTerms: Array.from(new Set(matchedTerms)),
        });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, topK);
  }

  getAllDocs(): KnowledgeDocument[] {
    return Array.from(this.docs.values());
  }

  getDocsByType(sourceType: SourceType): KnowledgeDocument[] {
    return Array.from(this.docs.values()).filter((d) => d.sourceType === sourceType);
  }

  getStats(): { totalDocs: number; lastSyncAt: number | null } {
    return { totalDocs: this.docs.size, lastSyncAt: this.lastSyncAt };
  }
}

export const vectorDb = new WebsiteVectorDatabase();
