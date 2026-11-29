"use strict";
// All policies are fictional examples created only for this demonstration.
const documents = {
  health: {
    id: "health", title: "Example Health Insurance Policy", category: "health insurance",
    clauses: [
      { id: "HI-01", heading: "Hospitalisation cover", text: "Eligible hospitalisation expenses may be covered subject to this policy's limits, waiting periods, deductibles and exclusions." },
      { id: "HI-02", heading: "Room-rent limit", text: "Room rent is covered up to INR 5,000 per day. Amounts exceeding this limit are not covered as room rent. Other hospital costs may have separate conditions." },
      { id: "HI-03", heading: "Waiting period", text: "Specified pre-existing diseases have a waiting period of 24 months from the policy start date. Claims during this waiting period are not covered for those conditions." },
      { id: "HI-04", heading: "Exclusion", text: "Cosmetic procedures undertaken solely for appearance are excluded unless specifically covered under another policy provision." },
      { id: "HI-05", heading: "Claims", text: "A claim requires supporting records and is assessed according to policy conditions. This document does not guarantee approval of any particular claim." }
    ]
  },
  motor: {
    id: "motor", title: "Example Motor Insurance Policy", category: "motor insurance",
    clauses: [
      { id: "MI-01", heading: "Accidental damage", text: "Covered accidental damage to the insured vehicle is subject to policy terms, exclusions and applicable deductions." },
      { id: "MI-02", heading: "Compulsory deductible", text: "For each eligible own-damage claim, the policyholder must pay the first INR 1,000 as a compulsory deductible." },
      { id: "MI-03", heading: "Exclusion", text: "Ordinary wear and tear and mechanical breakdown unrelated to an insured accident are not covered." },
      { id: "MI-04", heading: "Repairs", text: "Repair estimates and claims require assessment. The final settlement may be lower than the workshop's total invoice." }
    ]
  },
  investment: {
    id: "investment", title: "Example Investment Disclosure", category: "investment disclosure",
    clauses: [
      { id: "IN-01", heading: "Principal risk", text: "The invested principal is not guaranteed. Its market value may rise or fall, including below the original invested amount." },
      { id: "IN-02", heading: "Lock-in period", text: "Redemption is not permitted during the first 12 months from the investment date. Exceptions are not described in this sample disclosure." },
      { id: "IN-03", heading: "Returns", text: "Past performance is not a promise of future returns. No fixed or assured return is offered." },
      { id: "IN-04", heading: "Fees", text: "An annual management fee of 1% of assets is charged, subject to applicable terms. Other transaction costs may apply." }
    ]
  }
};
module.exports = { documents };
