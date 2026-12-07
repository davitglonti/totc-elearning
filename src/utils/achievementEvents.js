export function emitAchievementCheck() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('totc-achievement-check'));
  }
}

export async function withAchievementCheck(promise) {
  const result = await promise;
  emitAchievementCheck();
  return result;
}
