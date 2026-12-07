export interface FAQPoint {
  label?: string;
  text: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
  points?: FAQPoint[];
  footer?: string;
  category: string;
}
