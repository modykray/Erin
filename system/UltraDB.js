import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, accessSync, constants } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class UltraDB {
    #path;
    #saveTimer = null;
    
    constructor() {
        this.#path = this.#resolvePath();
        
        const dir = path.dirname(this.#path);
        if (!existsSync(dir)) {
            mkdirSync(dir, { recursive: true });
        }
        console.log('[ERIN-DB] path', this.#path);
        
        this.data = this.#load();
        return this.#createProxy();
    }
    
    #resolvePath() {
        const legacy = path.join(__dirname, 'database.json');
        try {
            const sp = process.env.SESSION_PATH;
            const dir = sp ? path.dirname(sp) : (process.env.DATA_DIR || '');
            if (!dir) return legacy;
            mkdirSync(dir, { recursive: true });
            accessSync(dir, constants.W_OK);
            const target = path.join(dir, 'database.json');
            if (!existsSync(target) && existsSync(legacy)) {
                copyFileSync(legacy, target);
                console.log('[ERIN-DB] migrated legacy database.json ->', target);
            }
            return target;
        } catch (e) {
            console.error('[ERIN-ERR] db path fallback to legacy:', e?.message);
            return legacy;
        }
    }

    #load() {
        try {
            if (existsSync(this.#path)) {
                const raw = readFileSync(this.#path, 'utf-8');
                if (raw.trim()) {
                    const parsed = JSON.parse(raw);
                    if (!parsed.groups) parsed.groups = {};
                    if (parsed.group && typeof parsed.group === 'object') {
                        for (const [k, v] of Object.entries(parsed.group)) {
                            parsed.groups[k] = parsed.groups[k] ? { ...v, ...parsed.groups[k] } : v;
                        }
                        delete parsed.group;
                    }
                    if (!parsed.users) parsed.users = {};
                    if (!parsed.lidmap || typeof parsed.lidmap !== 'object') parsed.lidmap = {};
                    if (parsed.dev === undefined) parsed.dev = false;
                    return parsed;
                }
            }
        } catch (e) {}
        return { groups: {}, users: {}, lidmap: {}, dev: false };
    }
    
    #save() {
        if (this.#saveTimer) clearTimeout(this.#saveTimer);
        this.#saveTimer = setTimeout(() => {
            try {
                writeFileSync(this.#path, JSON.stringify(this.data, null, 2));
            } catch (e) {}
            this.#saveTimer = null;
        }, 50);
    }
    
    #isValidId(id) {
        return id && !id.includes('@newsletter') && id.includes('@');
    }
    
    #createProxy() {
        const self = this;
        
        return new Proxy(this.data, {
            get(target, prop) {
                if (prop === 'groups' || prop === 'group') {
                    return new Proxy(target.groups, {
                        get(groupTarget, groupId) {
                            if (!self.#isValidId(groupId)) return undefined;
                            if (!groupTarget[groupId]) {
                                groupTarget[groupId] = {};
                                self.#save();
                            }
                            return new Proxy(groupTarget[groupId], {
                                set(obj, key, val) {
                                    if (val === false || val === 0 || val === undefined || val === null) {
                                        delete obj[key];
                                    } else {
                                        obj[key] = val;
                                    }
                                    if (Object.keys(obj).length === 0) {
                                        delete groupTarget[groupId];
                                    }
                                    self.#save();
                                    return true;
                                },
                                deleteProperty(obj, key) {
                                    delete obj[key];
                                    if (Object.keys(obj).length === 0) {
                                        delete groupTarget[groupId];
                                    }
                                    self.#save();
                                    return true;
                                }
                            });
                        },
                        set(groupTarget, groupId, val) {
                            if (!self.#isValidId(groupId)) return true; /* مفتاح غلط: نتجاهل الكتابة بدل ما نرمي استثناء */
                            if (val && typeof val === 'object' && Object.keys(val).length > 0) {
                                groupTarget[groupId] = val;
                            } else {
                                delete groupTarget[groupId];
                            }
                            self.#save();
                            return true;
                        },
                        deleteProperty(groupTarget, groupId) {
                            delete groupTarget[groupId];
                            self.#save();
                            return true;
                        }
                    });
                }
                
                if (prop === 'users') {
                    return new Proxy(target.users, {
                        get(userTarget, userId) {
                            if (!self.#isValidId(userId)) return undefined;
                            if (!userTarget[userId]) {
                                userTarget[userId] = {};
                                self.#save();
                            }
                            return new Proxy(userTarget[userId], {
                                set(obj, key, val) {
                                    if (val === false || val === 0 || val === undefined || val === null) {
                                        delete obj[key];
                                    } else {
                                        obj[key] = val;
                                    }
                                    if (Object.keys(obj).length === 0) {
                                        delete userTarget[userId];
                                    }
                                    self.#save();
                                    return true;
                                },
                                deleteProperty(obj, key) {
                                    delete obj[key];
                                    if (Object.keys(obj).length === 0) {
                                        delete userTarget[userId];
                                    }
                                    self.#save();
                                    return true;
                                }
                            });
                        },
                        set(userTarget, userId, val) {
                            if (!self.#isValidId(userId)) return true;
                            if (val && typeof val === 'object' && Object.keys(val).length > 0) {
                                userTarget[userId] = val;
                            } else {
                                delete userTarget[userId];
                            }
                            self.#save();
                            return true;
                        },
                        deleteProperty(userTarget, userId) {
                            delete userTarget[userId];
                            self.#save();
                            return true;
                        }
                    });
                }
                
                if (prop === 'lidmap') {
                    return new Proxy(target.lidmap, {
                        get(mapTarget, lid) {
                            return mapTarget[lid];
                        },
                        set(mapTarget, lid, val) {
                            if (!lid || !String(lid).includes('@')) return true;
                            if (val === undefined || val === null || val === '') delete mapTarget[lid];
                            else mapTarget[lid] = String(val);
                            self.#save();
                            return true;
                        },
                        deleteProperty(mapTarget, lid) {
                            delete mapTarget[lid];
                            self.#save();
                            return true;
                        }
                    });
                }
                
                if (prop === 'dev') {
                    return target.dev;
                }
                
                return target[prop];
            },
            
            set(target, prop, val) {
                if (prop === 'group') {
                    return true;
                }
                if (prop === 'lidmap') {
                    return true;
                }
                if (prop === 'groups' || prop === 'users') {
                    return false;
                }
                target[prop] = val;
                self.#save();
                return true;
            }
        });
    }
}

export default UltraDB;