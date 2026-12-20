// The one host function the engine's type check has to know about.
//
// This package is checked with no host types at all ("lib": ES2022, "types": []), so that using
// a Node or DOM API here is a compile error. But importing @proxytable/shared type-checks its
// sources too, and playmat.ts there calls atob, which every host provides. Declaring it here
// keeps that file checking without letting the rest of Node or the DOM in. Nothing in
// packages/rules may call it.
declare function atob(data: string): string;
