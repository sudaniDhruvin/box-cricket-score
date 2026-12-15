import { ApiError, isLoginRejected } from '../src/api/client';

describe('isLoginRejected', () => {
  it('signs out only when the server refuses the login', () => {
    expect(isLoginRejected(new ApiError('Please sign in again.', 401))).toBe(true);
    expect(isLoginRejected(new ApiError('You cannot do that.', 403))).toBe(true);
  });

  it('keeps the person signed in when offline or the server fails', () => {
    // No connection: the client reports status 0.
    expect(isLoginRejected(new ApiError('Could not connect.', 0))).toBe(false);
    expect(isLoginRejected(new ApiError('Something went wrong.', 500))).toBe(false);
    expect(isLoginRejected(new ApiError('Too many attempts.', 429))).toBe(false);
    expect(isLoginRejected(new Error('timeout'))).toBe(false);
  });
});
