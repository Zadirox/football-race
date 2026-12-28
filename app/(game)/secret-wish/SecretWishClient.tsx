'use client';
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { SecretWish, type WishClientAdapter } from '@/components/art12/SecretWish';
import { getMySecretWishAction, revealMySecretWishRecipientAction, saveMySecretWishLetterAction, claimMySecretWishGiftAction, revealMySecretWishSenderAction, type SecretWishResult } from '@/lib/actions/secret-wish';
import type { WishView } from '@/lib/secret-wish/model';

function unwrap(result:SecretWishResult<WishView>):WishView {
  if(!result.ok)throw new Error(result.message);
  return result.data;
}
/** Production-compatible boundary: no fixture, no client time or forced reward. */
export function SecretWishClient(){
  const router=useRouter();
  const adapter=useMemo<WishClientAdapter>(()=>({
    read:async()=>unwrap(await getMySecretWishAction()),
    draw:async()=>unwrap(await revealMySecretWishRecipientAction()),
    save:async(kind,letter)=>unwrap(await saveMySecretWishLetterAction({kind,letter})),
    claim:async(slot,selection)=>{
      const result=await claimMySecretWishGiftAction({slot,selection});
      if(!result.ok&&result.code==='DELIVERY_PENDING')return unwrap(await getMySecretWishAction());
      return unwrap(result);
    },
    reveal:async()=>unwrap(await revealMySecretWishSenderAction()),
  }),[]);
  return <SecretWish adapter={adapter} allowQA={false} onClose={()=>router.push('/')}/>;
}
