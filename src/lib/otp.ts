/**
 * Compatibility wrapper for legacy OTP endpoints.
 * All OTP records, signup sessions and verification state are persisted in MariaDB.
 */
import { parsePhone } from '@/lib/otp/phone';
import { requestCode,verifyCode,OtpFlowError } from '@/lib/otp/flow';
import { otpChannelSender } from '@/lib/otp/channels';

export function normalizePhone(raw:string):string{
  return raw.trim().replace(/^\+/,'').replace(/[\s\-()]/g,'');
}

export type OtpResult =
  | {ok:true;verified?:boolean;signupToken?:string;loginHint?:boolean;masked?:string;retryAfterSec?:number}
  | {ok:false;error:string;status:number};

export async function requestOtp(phone:string,ip:string|null=null,channel:'whatsapp'|'sms'='whatsapp'):Promise<OtpResult>{
  try{
    const parsed=await parsePhone(phone,'CM');
    const result=await requestCode(otpChannelSender,{
      phoneDigits:parsed.digits,country:parsed.country||'CM',callingCode:parsed.callingCode,
      ip,deviceId:null,lang:'fr',channel,
    });
    return {ok:true,masked:result.masked,retryAfterSec:result.retryAfterSec};
  }catch(error){
    if(error instanceof OtpFlowError)return {ok:false,error:error.code,status:error.status};
    return {ok:false,error:'OTP_SEND_FAILED',status:503};
  }
}

export async function verifyOtp(phone:string,code:string,ip:string|null=null):Promise<OtpResult>{
  try{
    const parsed=await parsePhone(phone,'CM');
    const result=await verifyCode({phoneDigits:parsed.digits,code,ip});
    return {ok:true,verified:true,signupToken:result.token,loginHint:result.loginHint};
  }catch(error){
    if(error instanceof OtpFlowError)return {ok:false,error:error.code,status:error.status};
    return {ok:false,error:'OTP_VERIFY_FAILED',status:503};
  }
}
