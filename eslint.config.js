import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import pluginVue from "eslint-plugin-vue";
import vueTsEslintConfig from "@vue/eslint-config-typescript";
import vueEslintConfigPrettier from "@vue/eslint-config-prettier";

export default tseslint.config(
  { ignores: ["data/**", "dist/**", ".claude/**", ".vitest/**", ".specs/**", ".impeccable/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  // `const { a: _a, ...reste } = x` : la façon courte d'enlever une clé.
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }] } },
  ...pluginVue.configs["flat/recommended"].map((c) => ({ ...c, files: ["app/web/**/*.vue"] })),
  ...vueTsEslintConfig().map((c) => ({ ...c, files: ["app/web/**/*.vue"] })),
  vueEslintConfigPrettier,
  {
    files: ["app/web/**"],
    languageOptions: { globals: { ...globals.browser } },
    rules: { "vue/multi-word-component-names": "off" },
  },
  // shadcn-vue : composants copiés, non retouchés à la main.
  { files: ["app/web/components/ui/**"], rules: { "vue/require-default-prop": "off" } },
);
