import React from "react";
import { testimonials as mockTestimonials } from "../../assets/data/mockData";
import Testimonials from "../reusable/Testimonials";
import { usePageTestimonials } from "../../utils/usePageTestimonials";

const CustomerTestimonial: React.FC = () => {
  const { testimonials } = usePageTestimonials("HOME", mockTestimonials, {
    fallbackOnVercel: true,
  });

  return <Testimonials testimonials={testimonials} />;
};

export default CustomerTestimonial;
