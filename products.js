// Add or edit products here. Replace sample cover paths and descriptions with your real product details.
export const products = [
  {
    id: 'interview-1000',
    slug: '1000-interview-questions',
    title: '1000 Interview Questions & Answers',
    category: 'Career & Placement',
    price: 49,
    oldPrice: 99,
    format: 'Digital eBook · PDF',
    badge: 'Bestseller',
    description: 'Build confidence before your next interview with a practical collection of questions, clear answers, and preparation techniques.',
    highlights: ['Technical and HR interview questions', 'Easy-to-understand answers', 'Preparation tips and techniques', 'Useful for students and freshers'],
    cover: 'interview-ebook',
    featured: true
  },
  {
    id: 'resume-starter',
    slug: 'resume-starter-kit',
    title: 'Resume Starter Kit',
    category: 'Career & Placement',
    price: 0,
    format: 'Digital resource',
    badge: 'Coming soon',
    description: 'A practical starter resource to help students organise their skills, projects and experience.',
    highlights: ['Student-friendly structure', 'Project description guidance', 'Skills checklist'],
    cover: 'resume-kit',
    featured: false,
    comingSoon: true
  },
  {
    id: 'developer-toolkit',
    slug: 'developer-toolkit',
    title: 'Developer Toolkit',
    category: 'Technology',
    price: 0,
    format: 'Digital resource',
    badge: 'Coming soon',
    description: 'A curated collection of useful learning and project-planning resources for aspiring developers.',
    highlights: ['Learning checklist', 'Project planning guide', 'Useful references'],
    cover: 'developer-kit',
    featured: false,
    comingSoon: true
  }
];

export const categories = ['All products', 'Career & Placement', 'Technology'];
export const formatPrice = (amount) => amount === 0 ? 'Free' : `₹${amount}`;
