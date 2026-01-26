// Local database types until auto-generated types are updated
// These match the schema created in the database migration

export type AppRole = 'admin' | 'hr_manager' | 'employee';

export interface Profile {
  id: string;
  user_id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface EmployeeResult {
  id: string;
  user_id: string;
  structured_data: Record<string, any> | null;
  processing_status: string;
  created_at: string;
  updated_at: string;
}

export interface DimUser {
  user_id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string | null;
  job_title: string | null;
  years_of_experience: number;
  profile_photo_url: string | null;
  linkedin_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface DimSkillCategory {
  category_id: string;
  category_name: string;
  description: string | null;
  icon: string | null;
  created_at: string;
}

export interface DimSkill {
  skill_id: string;
  skill_name: string;
  category_id: string | null;
  description: string | null;
  created_at: string;
}

export interface DimLocation {
  location_id: string;
  country: string;
  city: string | null;
  area: string | null;
  timezone: string | null;
  created_at: string;
}

export interface FactUserSkill {
  id: string;
  user_id: string;
  skill_id: string;
  location_id: string | null;
  proficiency_level: number;
  years_of_experience: number;
  is_primary_skill: boolean;
  extracted_at: string;
  source: string;
}

// Extended types for joins
export interface EmployeeResultWithProfile extends EmployeeResult {
  profiles?: Pick<Profile, 'username'> | null;
}
