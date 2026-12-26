import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/', 'node_modules/', 'next-env.d.ts', 'public/'] },
  ...next,
  ...typescript,
  {
    rules: {
      // Advice for the React Compiler, which this project does not use. The vendored React Bits
      // effects and the admin pages' load-on-mount pattern rely on what these forbid.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
];

export default config;
