export function reviewAuthRedirect(next: string | null): string {
  if (next && /^\/ratings(?:\/professor)?\?courseId=[1-9]\d*$/.test(next)) {
    return next;
  }
  return "/";
}
