
## Additional route checks

The `/food` route now renders the focused-core paused screen: restaurant ordering is paused, active services and Agent delivery are the available next paths, and legacy food records/code remain preserved without a public ordering entry point.

The `/agent` route is protected by the existing access-control layer and redirected an anonymous preview session to the standard Access Denied page. Its shared public shell now uses the focused navigation and footer. The Agent landing content remains available to authenticated Agent users and was updated to describe non-GPS request fulfillment, shopping, clear assignments, secure custody, local coverage, and Agent verification.
