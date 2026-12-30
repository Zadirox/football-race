import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
const ctx=vi.hoisted(()=>({actor:null as null|{role:string;profileId:string},database:true,begin:vi.fn(async(_options:string,fn:(tx:unknown)=>unknown)=>fn({})),read:vi.fn(),body:vi.fn()}));
vi.mock('@/lib/auth/session',()=>({getViewer:async()=>ctx.actor}));
vi.mock('@/lib/env',()=>({hasDatabase:()=>ctx.database}));
vi.mock('@/lib/db',()=>({db:()=>({begin:ctx.begin})}));
vi.mock('@/lib/repo/secret-wish-admin-audit',()=>({readSecretWishAdminAudit:ctx.read,readSecretWishAuditBody:ctx.body}));
import {getSecretWishAdminAuditAction,getSecretWishAdminLetterBodyAction} from '@/lib/actions/secret-wish-admin-audit';
const adminId='d19e0bd7-7d99-4767-aa11-a5b1d6193400',otherId='e19e0bd7-7d99-4767-aa11-a5b1d6193400';
const original=process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED;
beforeEach(()=>{vi.clearAllMocks();ctx.actor={role:'admin',profileId:adminId};ctx.database=true;process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED='true';});
afterEach(()=>{if(original===undefined)delete process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED;else process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED=original;});
describe('ART-12 административные действия',()=>{
 it('аноним и не-админ не могут получить список или текст',async()=>{ctx.actor=null;expect(await getSecretWishAdminAuditAction()).toMatchObject({ok:false,code:'AUTH_REQUIRED'});for(const role of ['player','spectator']){ctx.actor={role,profileId:adminId};expect(await getSecretWishAdminAuditAction()).toMatchObject({ok:false,code:'FORBIDDEN'});expect(await getSecretWishAdminLetterBodyAction({recipientId:otherId,slot:'own'})).toMatchObject({ok:false,code:'FORBIDDEN'});}expect(ctx.begin).not.toHaveBeenCalled();});
 it('флаг выключен или нет БД — отказ до запроса',async()=>{process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED='false';expect(await getSecretWishAdminAuditAction()).toMatchObject({ok:false,code:'FORBIDDEN'});process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED='true';ctx.database=false;expect(await getSecretWishAdminAuditAction()).toMatchObject({ok:false,code:'CONFIG_MISSING'});expect(ctx.begin).not.toHaveBeenCalled();});
 it('список только в repeatable-read read-only транзакции',async()=>{ctx.read.mockResolvedValue({rows:[]});expect(await getSecretWishAdminAuditAction()).toMatchObject({ok:true,data:{rows:[]}});expect(ctx.begin).toHaveBeenCalledWith('isolation level repeatable read read only',expect.any(Function));expect(ctx.read).toHaveBeenCalledWith({},adminId,expect.any(Boolean));expect(ctx.body).not.toHaveBeenCalled();});
 it('строгий вход: не разрешает sender/profile/time от клиента',async()=>{for(const payload of [{recipientId:'bad',slot:'own'},{recipientId:otherId,slot:'other'},{recipientId:otherId,slot:'own',actorId:otherId}])expect(await getSecretWishAdminLetterBodyAction(payload)).toMatchObject({ok:false,code:'INVALID_INPUT'});expect(ctx.begin).not.toHaveBeenCalled();});
 it('свой входящий блокируется до соединения с БД',async()=>{expect(await getSecretWishAdminLetterBodyAction({recipientId:adminId,slot:'incoming'})).toMatchObject({ok:false,code:'FORBIDDEN'});expect(ctx.begin).not.toHaveBeenCalled();});
 it('явный просмотр текста другого участника использует read-only',async()=>{ctx.body.mockResolvedValue('Тестовое письмо');expect(await getSecretWishAdminLetterBodyAction({recipientId:otherId,slot:'incoming'})).toEqual({ok:true,data:'Тестовое письмо'});expect(ctx.begin).toHaveBeenCalledWith('read only',expect.any(Function));expect(ctx.body).toHaveBeenCalledWith({},adminId,otherId,'incoming');});
});
