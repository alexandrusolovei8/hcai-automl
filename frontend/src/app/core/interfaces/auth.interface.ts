export enum ExperienceLevel {
  LOW = 'Bajo',
  MEDIUM = 'Medio',
  HIGH = 'Alto',
}

export interface LoginRequestDTO {
  email: string;
  password: string;
}

export interface RegisterRequestDTO {
  name: string;
  last_name: string;
  age: number;
  email: string;
  password: string;
  experience_level: ExperienceLevel;
}

export interface AuthResponse {
  username: string;
  userLastName: string;
  age: number;
  email: string;
  experienceLevel: ExperienceLevel;
}

export interface UserResponseDTO {
  id: number;
  name: string;
  last_name: string;
  age: number;
  email: string;
  experience_level: ExperienceLevel;
}
