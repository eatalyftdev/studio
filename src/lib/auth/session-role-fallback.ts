/**
 * Firestore collections the session endpoint may use to infer a role when a
 * Firebase ID token has no `role` claim yet. Order matters: the first existing
 * document wins.
 */
export const SESSION_ROLE_COLLECTIONS: ReadonlyArray<{ collection: string; role: string }> = [
  { collection: 'admins',           role: 'admin'   },
  { collection: 'drivers',          role: 'driver'  },
  { collection: 'vendors',          role: 'vendor'  },
  { collection: 'delivery_agents',  role: 'agent'   },
  { collection: 'agents',           role: 'agent'   },
  { collection: 'handymen',         role: 'handyman' },
  { collection: 'nannies',          role: 'nanny'   },
  { collection: 'hotel_managers',   role: 'hotel'   },
  { collection: 'hotels',           role: 'hotel'   },
  { collection: 'agency_managers',  role: 'agency'  },
  { collection: 'agencies',         role: 'agency'  },
  { collection: 'bus_operators',    role: 'agency'  },
  { collection: 'sub_agents',       role: 'sub_agent' },
  { collection: 'creators',         role: 'creator' },
  { collection: 'dispatch',         role: 'dispatch' },
  { collection: 'realtors',         role: 'realtor' },
];
