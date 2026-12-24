// Impressum (E-52): the only place with the provider's details. Replace every [placeholder]
// before deploying; scripts/check-impressum.mjs (run by scripts/deploy.sh) refuses otherwise.
// E-57: the e-mail address is kept in two parts and joined only in the browser, so the
// delivered files never hold it in one piece for address harvesters.

export const IMPRESSUM = {
  name: "Thomas Küfner",
  street: "Milly-Steger-Str. 20",
  city: "58093 Hagen",
  emailUser: "tkuefner",
  emailDomain: "gmail.com",
};

export function imprintEmail(): string {
  return [IMPRESSUM.emailUser, IMPRESSUM.emailDomain].join("@");
}
