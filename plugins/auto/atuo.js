import { getUser } from '../../lib/member.js';

export default async function before(m, { conn, bot }) {
    const g = global.db?.groups[m.chat];
    const { user: u } = await getUser(m, conn);
    
    if (u?.banned && !m.isOwner) { console.log('[ERIN-BAN] dropped', m.sender, 'in', m.chat); return true; }
    
    if (g?.adminOnly && !m.isOwner && !m.isAdmin) return true;
    
    if (global.db?.dev && !m.isOwner && !m.isGroup) return true;
    
    if (global.db?.ownerOnly && !m.isOwner) return true;
    
    return false;
};