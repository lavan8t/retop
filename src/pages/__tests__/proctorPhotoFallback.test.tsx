import { afterEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProctorCard } from '../profile';
import type { StudentProfile } from '../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const proctor: StudentProfile['proctor'] = {
  id: '19034',
  name: 'Dr Alice Brown',
  designation: 'Professor',
  school: 'SCOE',
  cabin: 'A1',
  dept: 'CSE',
  email: 'alice@vit.ac.in',
  mobile: '9876543210',
  photoUrl: 'https://vtop.vit.ac.in/vtop/users/image/staffPhoto?id=19034',
};

let host: HTMLDivElement;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

describe('proctor photo fallback', () => {
  it('replaces a failed photo with initials instead of a broken image', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<ProctorCard data={proctor} shape="rounded-[18px]" />);
    });

    expect(host.querySelector('img')).not.toBeNull();
    await act(async () => {
      host.querySelector('img')!.dispatchEvent(new Event('error'));
    });

    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('DA');
  });
});
