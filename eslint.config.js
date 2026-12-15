import js from '@eslint/js';
import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import refresh from 'eslint-plugin-react-refresh';

export default ts.config(js.configs.recommended, ...ts.configs.recommended, {
    plugins: { 'react-hooks': hooks, 'react-refresh': refresh },
    rules: {
        ...hooks.configs.recommended.rules,
        'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
        '@typescript-eslint/no-explicit-any': 'off',
        curly: ['error', 'all'],
    },
}, {
    files: ['client/src/{pages,components,layouts}/**/*.{ts,tsx}'],
    rules: {
        '@typescript-eslint/no-restricted-imports': ['error', {
            patterns: [{ group: ['@/api', '@/api/*'], allowTypeImports: true }],
        }],
    },
});
