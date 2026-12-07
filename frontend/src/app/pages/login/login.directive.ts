import { Directive } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';

@Directive()
export class LoginDirective {
  loginForm = new FormGroup({
    email: new FormControl('', Validators.required),
    password: new FormControl('', Validators.required),
  });
}
