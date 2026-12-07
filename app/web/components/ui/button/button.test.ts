import { expect, test } from "vitest";
import { buttonVariants } from ".";

test("la variante outline porte border-border-strong et bg-transparent, pas border-border ", () => {
  const classes = buttonVariants({ variant: "outline" }).split(/\s+/);
  expect(classes).toContain("border-border-strong");
  expect(classes).toContain("bg-transparent");
  expect(classes).not.toContain("border-border");
  expect(classes).not.toContain("bg-background");
});
