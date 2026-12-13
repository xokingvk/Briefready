export const COLOR_PALETTE_PRESETS = [
  {
    name: 'Indigo & Slate',
    primary: '#3B5BDB',
    secondary: '#EEF2FF',
    accentText: '#1C1E21',
  },
  {
    name: 'Forest & Cream',
    primary: '#2F6F5E',
    secondary: '#E6F2EE',
    accentText: '#1C1E21',
  },
  {
    name: 'Charcoal & Amber',
    primary: '#1F242D',
    secondary: '#F5E6CC',
    accentText: '#1C1E21',
  },
  {
    name: 'Terracotta & Sand',
    primary: '#B85D43',
    secondary: '#F9ECE7',
    accentText: '#1C1E21',
  },
  {
    name: 'Deep Navy & Sky',
    primary: '#1E3A5F',
    secondary: '#DCE8F5',
    accentText: '#1C1E21',
  },
  {
    name: 'Plum & Rose Mist',
    primary: '#6D3B5E',
    secondary: '#F4EAF1',
    accentText: '#1C1E21',
  },
];

// Backward compatibility alias
export const COLOR_PRESETS = COLOR_PALETTE_PRESETS;

// Part A: 4 fixed basic questions asked of every user before Groq generates tailored follow-ups.
export const BASIC_QUESTIONS = [
  {
    id: 'project_name',
    section: 'Basic Details',
    type: 'text',
    required: true,
    question: 'What is your project name?',
    description: 'This helps personalize your project brief and generated website previews.',
    placeholder: 'e.g., Atelier North, PulseDesk, GreenLeaf Bistro',
  },
  {
    id: 'website_category',
    section: 'Basic Details',
    type: 'single-choice',
    required: true,
    allowOther: true,
    otherKey: 'website_category_other',
    otherPlaceholder: 'Describe your website category...',
    question: 'Which category best describes the website you want to build?',
    description: 'Pick the closest fit—or choose Other to describe a custom or mixed concept.',
    options: [
      { value: 'E-commerce', label: 'E-commerce' },
      { value: 'Business / Corporate', label: 'Business / Corporate' },
      { value: 'Portfolio', label: 'Portfolio' },
      { value: 'Education', label: 'Education' },
      { value: 'Healthcare', label: 'Healthcare' },
      { value: 'Restaurant / Food', label: 'Restaurant / Food' },
      { value: 'Blog / News', label: 'Blog / News' },
      { value: 'SaaS / Web Application', label: 'SaaS / Web Application' },
      { value: 'Other', label: 'Other' },
    ],
  },
  {
    id: 'visual_style',
    section: 'Basic Details',
    type: 'visual-direction',
    required: true,
    question: 'Which visual direction feels closest to your brand?',
    description: 'Choose a visual personality and select your preferred brand colour palette.',
    options: [
      {
        value: 'Minimal and Clean',
        label: 'Minimal and Clean',
        hint: 'Generous whitespace, crisp typography, calm layout',
      },
      {
        value: 'Modern and Professional',
        label: 'Modern and Professional',
        hint: 'Structured hierarchy, clear grids, trustworthy framing',
      },
      {
        value: 'Creative and Colorful',
        label: 'Creative and Colorful',
        hint: 'Expressive visuals, dynamic rhythm, vibrant accents',
      },
      {
        value: 'Elegant and Luxury',
        label: 'Elegant and Luxury',
        hint: 'Refined proportions, editorial poise, curated contrast',
      },
      {
        value: 'Bold and Dynamic',
        label: 'Bold and Dynamic',
        hint: 'High-impact headlines and confident callouts',
      },
      {
        value: 'Playful and Friendly',
        label: 'Playful and Friendly',
        hint: 'Warm, approachable tone with inviting spacing',
      },
    ],
    presets: COLOR_PALETTE_PRESETS,
  },
  {
    id: 'core_features',
    section: 'Basic Details',
    type: 'multiple-choice',
    required: true,
    minSelections: 1,
    allowOther: true,
    otherKey: 'core_features_other',
    otherPlaceholder: 'Specify any other homepage section or feature...',
    question: 'Which homepage sections and features do you need?',
    description: 'Select everything you want represented on your website homepage.',
    options: [
      { value: 'Hero Section', label: 'Hero Section' },
      { value: 'About Us', label: 'About Us' },
      { value: 'Services', label: 'Services' },
      { value: 'Products', label: 'Products' },
      { value: 'Pricing', label: 'Pricing' },
      { value: 'Testimonials', label: 'Testimonials' },
      { value: 'Portfolio / Gallery', label: 'Portfolio / Gallery' },
      { value: 'Contact Form', label: 'Contact Form' },
      { value: 'FAQ', label: 'FAQ' },
      { value: 'Blog', label: 'Blog' },
      { value: 'Login / Signup', label: 'Login / Signup' },
      { value: 'Other', label: 'Other' },
    ],
  },
];

// Backward-compatible export
export const MOCK_QUESTIONS = BASIC_QUESTIONS;

// Legacy slug-to-label lookup preserved for formatting older submissions in Admin/Review.
export const LEGACY_OPTION_LABELS = {
  website_category: {
    ecommerce: 'E-commerce Store',
    saas: 'SaaS / Software Product',
    portfolio: 'Portfolio / Creative Studio',
    service: 'Company / Service Business',
    editorial: 'Editorial / Publication',
  },
  visual_style: {
    'minimal-editorial': 'Minimal & Editorial',
    'modern-saas': 'Modern Structured SaaS',
    'warm-crafted': 'Warm & Crafted',
    'bold-contrast': 'Bold & High-Contrast',
  },
  core_features: {
    'hero-cta': 'Hero Banner & Primary CTA',
    'catalog-showcase': 'Product or Service Showcase',
    'how-it-works': 'How It Works / Process Steps',
    testimonials: 'Customer Reviews & Social Proof',
    pricing: 'Pricing Tiers or Packages',
    'about-story': 'Brand Story / About Section',
    'contact-form': 'Contact & Inquiry Form',
    newsletter: 'Newsletter / Email Capture',
  },
};
