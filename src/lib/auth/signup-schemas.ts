import { z } from 'zod';

export function authValidation(fr: boolean) {
  return {
    required: fr ? 'Ce champ est requis.' : 'This field is required.',
    email: fr ? 'Saisissez une adresse e-mail valide.' : 'Enter a valid email address.',
    phone: fr ? 'Saisissez un numéro de téléphone valide.' : 'Enter a valid phone number.',
    min: (length: number) =>
      fr ? `${length} caractères minimum.` : `At least ${length} characters.`,
    passwordMin: fr ? '8 caractères minimum.' : 'At least 8 characters.',
    uppercase: fr ? 'Ajoutez une majuscule.' : 'Add an uppercase letter.',
    lowercase: fr ? 'Ajoutez une minuscule.' : 'Add a lowercase letter.',
    number: fr ? 'Ajoutez un chiffre.' : 'Add a number.',
    select: fr ? 'Choisissez une option.' : 'Choose an option.',
    positive: fr ? 'Saisissez un nombre valide.' : 'Enter a valid number.',
    rate: fr ? 'Le tarif minimum est de 500 FCFA par heure.' : 'The minimum rate is XAF 500 per hour.',
    city: fr ? 'Sélectionnez au moins une ville.' : 'Select at least one city.',
  };
}

function text(fr: boolean, min = 1, message?: string) {
  const v = authValidation(fr);
  return z.string({ required_error: v.required }).min(min, message ?? (min > 1 ? v.min(min) : v.required));
}

function email(fr: boolean) {
  const v = authValidation(fr);
  return z.string({ required_error: v.required }).email(v.email);
}

function phone(fr: boolean) {
  return text(fr, 9, authValidation(fr).phone);
}

function password(fr: boolean) {
  const v = authValidation(fr);
  return z
    .string({ required_error: v.required })
    .min(8, v.passwordMin)
    .regex(/[a-z]/, v.lowercase)
    .regex(/[A-Z]/, v.uppercase)
    .regex(/[0-9]/, v.number);
}

export function vendorSignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    ownerName: text(fr, 3),
    businessName: text(fr, 2),
    email: email(fr),
    phoneNumber: phone(fr),
    city: text(fr, 2),
    address: text(fr, 5),
    businessType: text(fr, 1, v.select),
    password: password(fr),
  });
}

export function hotelSignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    managerName: text(fr, 3),
    hotelName: text(fr, 2),
    email: email(fr),
    phoneNumber: phone(fr),
    city: text(fr, 2),
    address: text(fr, 5),
    hotelCategory: text(fr, 1, v.select),
    totalRooms: z.coerce.number({ required_error: v.required, invalid_type_error: v.positive }).min(1, v.positive),
    password: password(fr),
  });
}

export function handymanSignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    firstName: text(fr),
    lastName: text(fr),
    email: email(fr),
    phoneNumber: phone(fr),
    city: text(fr, 2),
    specialty: text(fr, 1, v.select),
    ratePerHour: z.coerce.number({ required_error: v.required, invalid_type_error: v.positive }).min(500, v.rate),
    password: password(fr),
  });
}

export function nannySignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    firstName: text(fr),
    lastName: text(fr),
    email: email(fr),
    phoneNumber: phone(fr),
    city: text(fr, 2),
    serviceType: text(fr, 1, v.select),
    ratePerHour: z.coerce.number({ required_error: v.required, invalid_type_error: v.positive }).min(500, v.rate),
    password: password(fr),
  });
}

export function agentSignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    fullName: text(fr, 3),
    email: email(fr),
    phoneNumber: phone(fr),
    password: password(fr),
    vehicleType: text(fr, 1, v.select),
    zone: text(fr, 2),
    city: text(fr, 2),
  });
}

export function creatorSignupSchema(fr: boolean) {
  const v = authValidation(fr);
  return z.object({
    fullName: text(fr, 3),
    email: email(fr),
    password: password(fr),
    handle: text(fr, 2),
    platform: text(fr, 1, v.select),
  });
}

export function agencySignupSchema(fr: boolean) {
  const v = authValidation(fr);
  const count = z.coerce
    .number({ required_error: v.required, invalid_type_error: v.positive })
    .min(0, v.positive)
    .default(0);
  return z.object({
    agencyName: text(fr, 2),
    managerName: text(fr, 3),
    email: email(fr),
    phoneNumber: phone(fr),
    headOffice: text(fr, 5),
    country: text(fr),
    cities: z.array(z.string(), { required_error: v.required }).min(1, v.city),
    fleet: z.object({
      bus75: count,
      bus65: count,
      bus50: count,
      bus30: count,
      bus18: count,
    }),
    password: password(fr),
  });
}

export type VendorSignupValues = z.infer<ReturnType<typeof vendorSignupSchema>>;
export type HotelSignupValues = z.infer<ReturnType<typeof hotelSignupSchema>>;
export type HandymanSignupValues = z.infer<ReturnType<typeof handymanSignupSchema>>;
export type NannySignupValues = z.infer<ReturnType<typeof nannySignupSchema>>;
export type AgentSignupValues = z.infer<ReturnType<typeof agentSignupSchema>>;
export type CreatorSignupValues = z.infer<ReturnType<typeof creatorSignupSchema>>;
export type AgencySignupValues = z.infer<ReturnType<typeof agencySignupSchema>>;
