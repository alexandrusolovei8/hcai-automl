import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ApiToken } from '../../../core/interfaces/api-token.interface';
import { ApiTokensService, toApiToken } from '../../../core/services/api-tokens/api-tokens.service';
import { LibApiTokens } from './lib-api-tokens';

const token = (id: number, name: string): ApiToken => ({
  id,
  name,
  prefix: 'hcai_abc123',
  createdAt: new Date(2026, 11, 1),
  lastUsedAt: null,
});

describe('LibApiTokens', () => {
  let fixture: ComponentFixture<LibApiTokens>;
  const service = { list: vi.fn(), create: vi.fn(), revoke: vi.fn() };
  const dialog = { open: vi.fn() };

  beforeEach(async () => {
    service.list.mockReturnValue(of([token(1, 'Portátil')]));
    service.create.mockReturnValue(
      of({ token: token(2, 'Claude Desktop'), secret: 'hcai_secreto' }),
    );
    service.revoke.mockReturnValue(of(undefined));
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });
    await TestBed.configureTestingModule({
      imports: [LibApiTokens],
      providers: [
        { provide: ApiTokensService, useValue: service },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LibApiTokens);
    fixture.detectChanges();
  });

  const host = () => fixture.nativeElement as HTMLElement;

  it('lists the active tokens by name and prefix, never a secret', () => {
    expect(host().querySelector('.token-list')?.textContent).toContain('Portátil');
    expect(host().textContent).toContain('hcai_abc123…');
    expect(host().querySelector('.secret')).toBeNull();
  });

  it('shows a new token once and hides it when the user confirms', () => {
    fixture.componentInstance.name = '  Claude Desktop ';
    fixture.componentInstance.create();
    fixture.detectChanges();
    expect(service.create).toHaveBeenCalledWith('Claude Desktop');
    expect(host().querySelector('.secret-value')?.textContent).toBe('hcai_secreto');
    expect(host().querySelectorAll('.token-list li').length).toBe(2);

    fixture.componentInstance.hideSecret();
    fixture.detectChanges();
    expect(host().textContent).not.toContain('hcai_secreto');
  });

  it('revokes a token after confirmation', () => {
    fixture.componentInstance.revoke(token(1, 'Portátil'));
    fixture.detectChanges();
    expect(service.revoke).toHaveBeenCalledWith(1);
    expect(host().querySelector('.token-list')).toBeNull();
  });

  it('maps the API dates', () => {
    const mapped = toApiToken({
      id: 1,
      name: 'x',
      prefix: 'hcai_x',
      created_at: '2026-12-01T10:00:00Z',
      last_used_at: null,
    });
    expect(mapped.createdAt.getUTCDate()).toBe(1);
    expect(mapped.lastUsedAt).toBeNull();
  });
});
