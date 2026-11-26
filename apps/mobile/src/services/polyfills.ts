/**
 * React Native Web API Polyfills
 *
 * Resolves:
 * - Supabase Storage upload crash: `TypeError: body.has is not a function (it is undefined)`
 *   React Native's built-in `FormData` (Libraries/Network/FormData.js) only implements `append`,
 *   `getAll`, and `getParts`. Modern `@supabase/storage-js` (StorageFileApi.ts prepareUploadFormData)
 *   checks `body.has('cacheControl')`, `body.has('metadata')`, `body.has('contentEncoding')`,
 *   as well as `forEach`, `get`, `set`, and `delete`.
 */

if (typeof global !== 'undefined') {
  const RNFormData = (global as any).FormData;

  if (RNFormData && RNFormData.prototype) {
    if (!RNFormData.prototype.has) {
      RNFormData.prototype.has = function (name: string): boolean {
        if (!Array.isArray(this._parts)) return false;
        return this._parts.some(([key]: [string, any]) => key === name);
      };
    }

    if (!RNFormData.prototype.get) {
      RNFormData.prototype.get = function (name: string): any {
        if (!Array.isArray(this._parts)) return null;
        const match = this._parts.find(([key]: [string, any]) => key === name);
        return match ? match[1] : null;
      };
    }

    if (!RNFormData.prototype.set) {
      RNFormData.prototype.set = function (name: string, value: any): void {
        if (!Array.isArray(this._parts)) {
          this._parts = [];
        }
        this._parts = this._parts.filter(([key]: [string, any]) => key !== name);
        this._parts.push([name, value]);
      };
    }

    if (!RNFormData.prototype.delete) {
      RNFormData.prototype.delete = function (name: string): void {
        if (Array.isArray(this._parts)) {
          this._parts = this._parts.filter(([key]: [string, any]) => key !== name);
        }
      };
    }

    if (!RNFormData.prototype.forEach) {
      RNFormData.prototype.forEach = function (
        callback: (value: any, key: string, parent: any) => void,
        thisArg?: any
      ): void {
        if (Array.isArray(this._parts)) {
          this._parts.forEach(([key, value]: [string, any]) => {
            callback.call(thisArg, value, key, this);
          });
        }
      };
    }

    if (!RNFormData.prototype.entries) {
      RNFormData.prototype.entries = function* () {
        if (Array.isArray(this._parts)) {
          for (const [key, value] of this._parts) {
            yield [key, value];
          }
        }
      };
    }

    if (!RNFormData.prototype.keys) {
      RNFormData.prototype.keys = function* () {
        if (Array.isArray(this._parts)) {
          for (const [key] of this._parts) {
            yield key;
          }
        }
      };
    }

    if (!RNFormData.prototype.values) {
      RNFormData.prototype.values = function* () {
        if (Array.isArray(this._parts)) {
          for (const [, value] of this._parts) {
            yield value;
          }
        }
      };
    }

    if (!RNFormData.prototype[Symbol.iterator]) {
      RNFormData.prototype[Symbol.iterator] = function () {
        return (this as any).entries();
      };
    }
  }
}

export {};
