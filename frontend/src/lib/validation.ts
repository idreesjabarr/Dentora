import type { Dictionary } from "@/i18n";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export function isStrongPassword(value: string): boolean {
  return STRONG_PASSWORD_PATTERN.test(value);
}

export function validateSignIn(values: { email: string; password: string }, t: Dictionary): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.email.trim()) errors.email = t.auth.signIn.validationEmailRequired;
  else if (!isValidEmail(values.email)) errors.email = t.auth.signIn.validationEmailInvalid;
  if (!values.password) errors.password = t.auth.signIn.validationPasswordRequired;
  return errors;
}

export interface SignUpValues {
  account_type: string;
  full_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  university: string;
  academic_year: string;
  specialisation: string;
  qualifications: string;
  country: string;
  city: string;
}

export function validateSignUp(values: SignUpValues, t: Dictionary): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.account_type) errors.account_type = t.auth.signUp.validationAccountType;
  if (!values.full_name.trim()) errors.full_name = t.auth.signUp.validationNameRequired;
  if (!values.email.trim()) errors.email = t.auth.signUp.validationEmailRequired;
  else if (!isValidEmail(values.email)) errors.email = t.auth.signUp.validationEmailInvalid;
  if (!isStrongPassword(values.password)) errors.password = t.auth.signUp.validationPasswordWeak;
  if (values.password !== values.password_confirmation) {
    errors.password_confirmation = t.auth.signUp.validationPasswordMismatch;
  }
  if (!values.country.trim()) errors.country = t.auth.signUp.validationRequired;
  if (!values.city.trim()) errors.city = t.auth.signUp.validationRequired;

  if (values.account_type === "student") {
    if (!values.university.trim()) errors.university = t.auth.signUp.validationRequired;
    if (!values.academic_year) errors.academic_year = t.auth.signUp.validationAcademicYear;
  }
  if (values.account_type === "dentist" || values.account_type === "specialist") {
    if (!values.university.trim()) errors.university = t.auth.signUp.validationRequired;
    if (!values.specialisation.trim()) errors.specialisation = t.auth.signUp.validationRequired;
    if (!values.qualifications.trim()) errors.qualifications = t.auth.signUp.validationRequired;
  }
  if (values.account_type === "instructor") {
    if (!values.specialisation.trim()) errors.specialisation = t.auth.signUp.validationRequired;
  }
  return errors;
}
