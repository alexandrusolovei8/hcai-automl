import { Component } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterModule } from '@angular/router';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-navbar',
  imports: [MatTabsModule, RouterModule],
  templateUrl: './lib-navbar.html',
  styleUrl: './lib-navbar.scss',
})
export class LibNavbar {}
