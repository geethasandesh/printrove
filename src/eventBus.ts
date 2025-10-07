import { EventEmitter } from "events";

/**
 * Central event bus for application-wide events.
 * Other modules can import this and listen or emit events.
 */
export const eventBus = new EventEmitter();
