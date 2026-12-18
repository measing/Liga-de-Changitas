import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
export default [
 {ignores:['dist/**','release-dist/**','node_modules/**','functions/node_modules/**','.firebase/**','package-lock.json','functions/package-lock.json']},
 js.configs.recommended,
 ...ts.configs.recommended,
 {files:['src/**/*.{ts,tsx}'],languageOptions:{globals:globals.browser},rules:{'@typescript-eslint/no-explicit-any':'off'}},
 {files:['vite.config.ts','tests/**/*.{ts,js,mjs,cjs}','functions/**/*.{js,mjs,cjs}'],languageOptions:{globals:globals.node}},
]
