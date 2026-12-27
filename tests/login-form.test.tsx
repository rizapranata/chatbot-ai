import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LoginForm } from "../src/features/auth/login-form";
it("does not submit credentials in a URL before hydration", () => {
  expect(renderToStaticMarkup(<LoginForm />)).toContain('method="post"');
});
