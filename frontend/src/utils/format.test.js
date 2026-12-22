import { formatEventDate, toDateInputValue, getErrorMessage, isStaff } from "./format";

describe("formatEventDate", () => {
  it("shows a dash for an empty value", () => {
    expect(formatEventDate("")).toBe("—");
    expect(formatEventDate(null)).toBe("—");
  });

  it("returns the original text when the date is invalid", () => {
    expect(formatEventDate("soon")).toBe("soon");
  });

  it("formats a valid date", () => {
    expect(formatEventDate("2030-05-17T12:00:00.000Z")).toMatch(/2030/);
  });
});

describe("toDateInputValue", () => {
  it("returns YYYY-MM-DD for a valid date", () => {
    expect(toDateInputValue("2030-05-17T10:30:00.000Z")).toBe("2030-05-17");
  });

  it("returns an empty string for missing or invalid input", () => {
    expect(toDateInputValue(undefined)).toBe("");
    expect(toDateInputValue("nope")).toBe("");
  });
});

describe("getErrorMessage", () => {
  it("prefers the message sent by the API", () => {
    expect(getErrorMessage({ response: { data: { message: "Event is full" } }, message: "x" }, "fallback")).toBe("Event is full");
  });

  it("falls back to the error message, then to the default", () => {
    expect(getErrorMessage({ message: "Network Error" }, "fallback")).toBe("Network Error");
    expect(getErrorMessage({}, "fallback")).toBe("fallback");
  });
});

describe("isStaff", () => {
  it("is true only for core and admin", () => {
    expect(isStaff({ role: "core" })).toBe(true);
    expect(isStaff({ role: "admin" })).toBe(true);
    expect(isStaff({ role: "volunteer" })).toBe(false);
    expect(isStaff({ role: "participant" })).toBe(false);
    expect(isStaff(null)).toBe(false);
  });
});
