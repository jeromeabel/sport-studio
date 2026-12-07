import { expect, test } from "vitest";
import { buttonVariants } from ".";

test("la variante outline porte border-border-strong et bg-transparent, pas border-border ", () => {
  const classes = buttonVariants({ variant: "outline" }).split(/\s+/);
  expect(classes).toContain("border-border-strong");
  expect(classes).toContain("bg-transparent");
  expect(classes).not.toContain("border-border");
  expect(classes).not.toContain("bg-background");
});

test("bouton plein désactivé : border-border-strong", () => {
  const classes = buttonVariants({ variant: "default" }).split(/\s+/);
  expect(classes).toContain("disabled:border-border-strong");
  expect(classes).not.toContain("disabled:border-outline-dim");
  expect(classes).toContain("disabled:bg-transparent");
});
