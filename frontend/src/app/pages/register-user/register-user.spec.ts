import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroupDirective } from '@angular/forms';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { ExperienceLevel, RegisterRequestDTO } from '../../core/interfaces/auth.interface';
import { AuthService } from '../../core/services/auth/auth.service';
import { NotificationService } from '../../core/services/notification.service';

import { RegisterUser } from './register-user';

describe('RegisterUser', () => {
  let component: RegisterUser;
  let fixture: ComponentFixture<RegisterUser>;
  const registerUser = vi.fn();

  beforeEach(async () => {
    registerUser.mockReset();
    registerUser.mockImplementation((data: RegisterRequestDTO) =>
      of({ username: data.name, experienceLevel: data.experience_level }),
    );
    await TestBed.configureTestingModule({
      imports: [RegisterUser],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { registerUser } },
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RegisterUser);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  /** Fill in the form with the first `right` answers correct, and send it. */
  function register(right: number): { level: ExperienceLevel; destination: unknown } {
    component.userForm.patchValue({
      name: 'Ana',
      lastName: 'García',
      age: 30 as never,
      email: 'ana@example.com',
      password: 'secreta',
    });
    component.quizQuestions.forEach((question, index) => {
      const wrong = question.options.find((o) => o.value !== question.correctAnswer);
      component.quizForm
        .get(question.id)
        ?.setValue(index < right ? question.correctAnswer : wrong?.value);
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.onSubmit({ resetForm: () => undefined } as FormGroupDirective);
    return {
      level: registerUser.mock.calls[0][0].experience_level,
      destination: navigate.mock.calls[0][0],
    };
  }

  it('asks six questions, so every level can be reached', () => {
    expect(component.quizQuestions.length).toBe(6);
  });

  it.each([
    [0, ExperienceLevel.LOW],
    [3, ExperienceLevel.LOW],
    [4, ExperienceLevel.MEDIUM],
    [5, ExperienceLevel.MEDIUM],
    [6, ExperienceLevel.HIGH],
  ])('%i right answers give the level %s', (right, level) => {
    expect(register(right).level).toBe(level);
  });

  it('lands on the dashboard whatever the level', () => {
    expect(register(0).destination).toEqual(['/inicio']);
  });
});
