import { AuthResponse, RegisterRequestDTO } from '../../core/interfaces/auth.interface';

export class RegisterUserMapper {
  static toRegisterRequestDTO(dto: RegisterRequestDTO): AuthResponse {
    return {
      username: dto.name,
      userLastName: dto.last_name,
      age: dto.age,
      email: dto.email,
      experienceLevel: dto.experience_level,
    };
  }
}
