// What the menu and the account service tell each other, in a file with no
// imports: the menu is in the startup bundle and the service must not be.
//   calm     nothing on screen holds a copy of what is stored (HubScreen)
//   reload   reads the profiles again (HubScreen)
//   menu()   the plain menu has just come up (hub/online.js)
export const accountHub = {};
