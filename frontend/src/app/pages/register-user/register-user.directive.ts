import { Directive } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { AI_QUESTIONS } from '../../core/services/ia-questions.mock';
import { ExperienceLevel } from '../../core/interfaces/auth.interface';
const EXPERTISE_THRESHOLD_MEDIUM = 4;
const EXPERTISE_THRESHOLD_HIGH = 6;

@Directive()
export class RegisterUserForm {
  quizQuestions = AI_QUESTIONS;

  userForm = new FormGroup({
    name: new FormControl('', Validators.required),
    lastName: new FormControl('', Validators.required),
    age: new FormControl(null, [Validators.required, Validators.min(0)]),
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(6)]),
  });

  quizForm = this._buildQuizForm();

  registerForm = new FormGroup({
    userForm: this.userForm,
    quizForm: this.quizForm,
  });

  // Construir el formulario a partir de las preguntas
  private _buildQuizForm(): FormGroup {
    const controls: Record<string, FormControl> = {};

    this.quizQuestions.forEach((q) => {
      controls[q.id] = new FormControl('', Validators.required);
    });

    return new FormGroup(controls);
  }

  // Método para comprobar si el usuario es experto
  protected _checkExpertise(): ExperienceLevel {
    let correctAnswers = 0;
    const userAnswers = this.quizForm.value;
    this.quizQuestions.forEach((q) => {
      if (userAnswers[q.id] === q.correctAnswer) {
        correctAnswers++;
      }
    });

    let expLevel: ExperienceLevel = ExperienceLevel.LOW;
    if (correctAnswers >= EXPERTISE_THRESHOLD_MEDIUM) {
      expLevel = ExperienceLevel.MEDIUM;
    } else if (correctAnswers >= EXPERTISE_THRESHOLD_HIGH) {
      expLevel = ExperienceLevel.HIGH;
    }
    return expLevel;
  }
}
