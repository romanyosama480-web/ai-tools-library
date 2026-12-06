# The owner claim, and what the account page shows when it is refused

Whoever signs in first with the owner address becomes the full owner, but only through a guard
that refuses everything else. This note records how that works and what a refused account sees,
because a silent fallback to "normal user" was the original bug.

## Roles

- **Full owner**: the account whose uid is listed in `meta/owners`. One document, an array of uids.
  Only full owners see Admin, the member roster, role changes and the site settings.
- **Partial owner**: a member record with `role: 'partial_owner'`, handed out by a full owner.
- **User**: everyone else. A member record with `role: 'user'`, or no record at all.

The register is a single document on purpose: Security Rules cannot count documents, so the rules
can check its size instead. It can never be emptied and it can never be deleted.

## The claim

`src/app/store.tsx` runs the claim on sign-in, after the session resolves:

1. If the signed-in account's email is the configured owner address (`appConfig.ownerEmail`, set at
   build time through `VITE_OWNER_EMAIL`) and the register is empty, it writes the register with its
   own uid.
2. If the register already holds a different account, it sets the `mismatch` state instead of
   writing anything.
3. If the account's uid is in the register, the role resolves to `full_owner` and that is cached for
   the next paint.

`firestore.rules` refuses the write unless all of these hold: the caller is signed in, the token
email is exactly the owner address, the token says the email is verified, the new register holds
exactly one uid, and that uid is the caller's own. So a wrong address, an unverified address, or a
second claimant cannot take ownership, and an existing register cannot be overwritten.

## What the account page shows

`src/pages/account.tsx` renders the claim state, so a refusal is visible instead of silent:

- **Refused**: a red notice titled "Ownership claim refused", the real error code and message from
  the server, and a badge next to the account name. If the address is not verified yet, the notice
  explains that the server refuses the claim until the verification link is clicked and offers a
  **Send verification** button. That is the expected state for a new email and password account.
- **Mismatch**: an amber notice explaining that the address is the owner address but the register
  already holds a different account, so no new register is created.
- **Claimed**: a plain confirmation.

The refusal carries the server's own code (`permission-denied` for a rules refusal) and message, so
the cause is never guessed. The account page also shows the resolved role, the sign-in method and
the verification status, and it offers to refresh the verification state after the link is clicked.

## If the claim is refused

1. Check the address is the configured owner address. A different address can never claim.
2. Check the account is verified. Email and password accounts start unverified, so the claim is
   refused until the link in the inbox is clicked.
3. Click **Send verification** on the account page, follow the link, then **I verified it, refresh
   status**. The claim runs again on the next sign-in.
4. If the register already holds another account, the mismatch notice says so. Removing a full owner
   is done in the register by an existing full owner, never by the claimant.

## Related files

- `src/app/store.tsx`: the claim flow and the claim state machine.
- `src/data/roles.ts`: the Firestore implementation, including `claimFirstFullOwner`.
- `firestore.rules`: the guard on `meta/owners`.
- `src/pages/account.tsx`: the notices, the badge and the verification button.
- `src/config/appConfig.ts`: where the owner address is configured.
