export const confirmationWordMatches = (requiredWord: string | undefined, value: string) =>
  !requiredWord || value === requiredWord;