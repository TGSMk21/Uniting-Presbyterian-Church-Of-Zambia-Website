// A browser has no phone calendar: "Add to calendar" says so instead.
export const phoneCalendar = {
  available: false,
  permission: async () => false,
  create: async () => "",
  remove: async () => {},
};
