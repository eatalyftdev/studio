import { NextRequest,NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { adminAuth } from '@/lib/firebase/admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { generateReferralCode } from '@/lib/auth/roles';
import { getPostSignupDestination } from '@/lib/route-policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const ROLE_ALIASES:Record<string,string>={
  user:'customer',customer:'customer',rider:'rider',
  driver:'driver',vendor:'vendor',store:'vendor',shop:'vendor',
  agent:'delivery_agent',delivery_agent:'delivery_agent',
  handyman:'handyman',nanny:'nanny',
  hotel:'hotel_manager',hotel_manager:'hotel_manager',
  creator:'creator',influencer:'creator',
  agency:'agency',agency_manager:'agency',bus_operator:'agency',
};
const SELF_SIGNUP_ROLES=new Set([
  'customer','rider','driver','delivery_agent','vendor','handyman',
  'nanny','hotel_manager','creator','agency',
]);

export async function POST(req:NextRequest){
  let createdFirebaseUser=false;
  let userId:string|undefined;
  try{
    const body=await req.json().catch(()=>null);
    if(!body||typeof body!=='object')return NextResponse.json({error:'Invalid request body.'},{status:400});
    const {
      role:requestedRole,full_name,email,phone,password,referred_by_code,
      firebase_id_token,...roleFields
    }=body as Record<string,any>;

    const role=ROLE_ALIASES[String(requestedRole||'').trim().toLowerCase()];
    if(!role||!SELF_SIGNUP_ROLES.has(role))
      return NextResponse.json({error:'This account type cannot be self-registered. Contact EataLyft support or an administrator.'},{status:403});
    if(typeof full_name!=='string'||full_name.trim().length<2||full_name.trim().length>160)
      return NextResponse.json({error:'A valid full name is required.'},{status:400});
    if(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>254)
      return NextResponse.json({error:'A valid email address is required.'},{status:400});
    if(typeof password!=='string'||password.length<8||password.length>128)
      return NextResponse.json({error:'Password must be at least 8 characters.'},{status:400});

    const normalizedEmail=email.trim().toLowerCase();
    let normalizedPhone=typeof phone==='string'&&phone.trim()
      ?(phone.trim().startsWith('+')?phone.trim():`+${phone.trim().replace(/\D/g,'').startsWith('237')?phone.trim().replace(/\D/g,''):`237${phone.trim().replace(/\D/g,'')}`}`)
      :null;
    let phoneVerified=false;

    if(typeof firebase_id_token==='string'&&firebase_id_token){
      const decoded=await adminAuth.verifyIdToken(firebase_id_token).catch(()=>null);
      if(!decoded||typeof decoded.phone_number!=='string')
        return NextResponse.json({error:'A valid phone-authenticated Firebase token is required.'},{status:401});
      if(normalizedPhone&&normalizedPhone!==decoded.phone_number)
        return NextResponse.json({error:'The verified phone number does not match the submitted number.'},{status:403});
      normalizedPhone=decoded.phone_number;
      phoneVerified=true;
      userId=decoded.uid;
      const update:Record<string,string>={email:normalizedEmail,password,displayName:full_name.trim()};
      if(normalizedPhone&&!decoded.phone_number)update.phoneNumber=normalizedPhone;
      try{await adminAuth.updateUser(userId,update);}
      catch(error){
        const code=(error as {code?:string})?.code;
        if(code==='auth/email-already-exists')return NextResponse.json({error:'An account with this email already exists. Please log in.'},{status:409});
        throw error;
      }
    }else{
      const created=await adminAuth.createUser({
        email:normalizedEmail,password,displayName:full_name.trim(),
        ...(normalizedPhone?{phoneNumber:normalizedPhone}:{}),
      });
      userId=created.uid;
      createdFirebaseUser=true;
    }

    const status=['customer','rider','creator'].includes(role)?'active':'pending';
    const profile:Record<string,unknown>={
      registrationSource:firebase_id_token?'verified_phone':'email_password',
      referredByCode:typeof referred_by_code==='string'?referred_by_code.trim().toUpperCase():null,
      ...roleFields,
    };

    switch(role){
      case 'vendor':
        Object.assign(profile,{
          businessName:roleFields.business_name,
          businessType:roleFields.business_type,
          address:roleFields.address,city:roleFields.city,
          description:roleFields.description??'',isOpen:false,rating:0,
        });
        break;
      case 'driver':
        Object.assign(profile,{
          vehicleType:roleFields.vehicle_type,vehiclePlate:roleFields.vehicle_plate,
          vehicleMake:roleFields.vehicle_make??'',idNumber:roleFields.id_number,
          city:roleFields.city,isAvailable:false,isVerified:false,rating:0,totalRides:0,
        });
        break;
      case 'delivery_agent':
        Object.assign(profile,{
          vehicleType:roleFields.vehicle_type,zone:roleFields.zone??roleFields.city??'',
          city:roleFields.city,isOnline:false,isAvailable:false,todayDeliveries:0,todayEarnings:0,rating:0,
        });
        break;
      case 'creator':
        Object.assign(profile,{
          referralCode:(typeof roleFields.referral_code==='string'&&roleFields.referral_code.trim())||generateReferralCode(full_name),
          handle:roleFields.handle??'',platform:roleFields.platform,
          audienceSize:roleFields.audience_size??'',tier:'bronze',totalReferrals:0,
        });
        break;
      case 'agency':{
        const fleetInput=(roleFields.fleet??{}) as Record<string,unknown>;
        const fleet=Object.fromEntries(['bus75','bus65','bus50','bus30','bus18'].map(key=>[key,Math.max(0,Number(fleetInput[key])||0)]));
        Object.assign(profile,{
          agencyName:roleFields.agency_name??full_name,headOffice:roleFields.head_office??'',
          country:roleFields.country??'Cameroon',operatingCities:roleFields.operating_cities??[],
          fleet,isVerified:false,
        });
        break;
      }
      case 'handyman':
        Object.assign(profile,{
          services:Array.isArray(roleFields.services)?roleFields.services:[roleFields.services].filter(Boolean),
          experienceYrs:Number(roleFields.experience_yrs)||0,ratePerHour:Number(roleFields.rate_per_hour)||0,
          city:roleFields.city,isAvailable:false,rating:0,
        });
        break;
      case 'nanny':
        Object.assign(profile,{
          serviceType:roleFields.service_type??'nanny',ratePerHour:Number(roleFields.rate_per_hour)||0,
          city:roleFields.city,isAvailable:false,rating:0,isVerified:false,
        });
        break;
      case 'hotel_manager':
        Object.assign(profile,{
          hotelName:roleFields.hotel_name,hotelCategory:roleFields.hotel_category??'3_star',
          totalRooms:Number(roleFields.total_rooms)||0,address:roleFields.address??'',
          city:roleFields.city,isActive:false,rating:0,
        });
        break;
      default:break;
    }

    const saved=await ensureFirebaseUserProfile({
      uid:userId,email:normalizedEmail,phone:normalizedPhone,fullName:full_name.trim(),
      role,status,emailVerified:false,phoneVerified,profile,
    });
    const effectiveStatus=saved.status;
    runInBackground(async()=>{
      const {sendEmail}=await import('@/lib/mail/mailgun');
      const {welcomeTemplate}=await import('@/lib/mail/templates');
      const firstName=full_name.trim().split(/\s+/)[0]||full_name;
      await sendEmail({
        to:normalizedEmail,subject:`Welcome to EataLyft, ${firstName}!`,
        html:welcomeTemplate({name:firstName,role}),templateName:'welcome',
        from:'noreply',variables:{name:firstName,role},
      });
    },'auth/signup:welcome-email');

    return NextResponse.json({
      success:true,role,status:effectiveStatus,
      redirectTo:getPostSignupDestination(role,effectiveStatus),
    },{status:201});
  }catch(error){
    if(createdFirebaseUser&&userId)await adminAuth.deleteUser(userId).catch(()=>undefined);
    const code=(error as {code?:string})?.code;
    if(code==='auth/email-already-exists'||code==='auth/phone-number-already-exists')
      return NextResponse.json({error:'An account with this email or phone already exists. Please log in.'},{status:409});
    const message=error instanceof Error?error.message:'unknown';
    console.error('[signup] MariaDB profile creation failed:',message);
    return NextResponse.json({error:'Profile setup failed. Please try again.'},{status:503});
  }
}
