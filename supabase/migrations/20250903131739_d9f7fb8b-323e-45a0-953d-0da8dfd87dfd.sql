-- Insert mock employee results data
INSERT INTO employee_results (user_id, structured_data, processing_status) VALUES
('ca603336-7b13-4758-a268-7205e49ee474', '{
  "personalInfo": {
    "fullName": "Sarah Johnson", 
    "email": "sarah.johnson@email.com",
    "phone": "+1-555-0123",
    "linkedin": "linkedin.com/in/sarahjohnson",
    "location": "New York, NY"
  },
  "workExperience": [
    {
      "company": "Tech Solutions Inc",
      "position": "Senior Software Engineer", 
      "duration": "2021 - Present",
      "responsibilities": ["Led development of microservices architecture", "Mentored junior developers", "Implemented CI/CD pipelines"]
    },
    {
      "company": "StartupXYZ",
      "position": "Full Stack Developer",
      "duration": "2019 - 2021", 
      "responsibilities": ["Built React applications", "Developed REST APIs", "Database optimization"]
    }
  ],
  "skills": ["JavaScript", "React", "Node.js", "Python", "AWS", "Docker", "MongoDB"],
  "education": [
    {
      "degree": "Bachelor of Computer Science",
      "institution": "MIT", 
      "year": "2019"
    }
  ],
  "certifications": ["AWS Certified Developer", "Scrum Master Certified"]
}', 'completed'),

('50bbaeec-6ea1-4b9f-817a-08909de2ae1a', '{
  "personalInfo": {
    "fullName": "Michael Chen",
    "email": "michael.chen@email.com", 
    "phone": "+1-555-0456",
    "linkedin": "linkedin.com/in/michaelchen",
    "location": "San Francisco, CA"
  },
  "workExperience": [
    {
      "company": "DataCorp",
      "position": "Data Scientist",
      "duration": "2020 - Present", 
      "responsibilities": ["Developed ML models for customer segmentation", "Built data pipelines", "Created analytics dashboards"]
    },
    {
      "company": "Analytics Pro",
      "position": "Junior Data Analyst",
      "duration": "2018 - 2020",
      "responsibilities": ["Performed statistical analysis", "Created reports", "Data visualization"]
    }
  ],
  "skills": ["Python", "R", "SQL", "TensorFlow", "Pandas", "Tableau", "Machine Learning"],
  "education": [
    {
      "degree": "Master of Data Science",
      "institution": "Stanford University",
      "year": "2018"
    }
  ],
  "certifications": ["Google Cloud Professional Data Engineer", "Tableau Desktop Specialist"]
}', 'completed'),

('c5270c95-2412-43f6-89cb-016e3890daa6', '{
  "personalInfo": {
    "fullName": "Emily Rodriguez",
    "email": "emily.rodriguez@email.com",
    "phone": "+1-555-0789", 
    "linkedin": "linkedin.com/in/emilyrodriguez",
    "location": "Austin, TX"
  },
  "workExperience": [
    {
      "company": "Design Studio Plus",
      "position": "UX/UI Designer",
      "duration": "2019 - Present",
      "responsibilities": ["Created user interface designs", "Conducted user research", "Prototyped mobile applications"]
    },
    {
      "company": "Creative Agency",
      "position": "Graphic Designer", 
      "duration": "2017 - 2019",
      "responsibilities": ["Designed marketing materials", "Brand identity development", "Web design"]
    }
  ],
  "skills": ["Figma", "Adobe Creative Suite", "Sketch", "Prototyping", "User Research", "HTML/CSS"],
  "education": [
    {
      "degree": "Bachelor of Fine Arts in Graphic Design",
      "institution": "Art Institute of Austin",
      "year": "2017"
    }
  ],
  "certifications": ["Google UX Design Certificate", "Adobe Certified Expert"]
}', 'completed')