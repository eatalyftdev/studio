
'use client';

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";

export default function PartnerWithUsSection() {
    const driverImg = PlaceHolderImages.find(img => img.id === 'partner-driver');
    const vendorImg = PlaceHolderImages.find(img => img.id === 'partner-vendor');
    const deliveryImg = PlaceHolderImages.find(img => img.id === 'logistics-bike');
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const router = useRouter();

    const handleBecomePartner = async () => {
        if (!user || !firestore) {
            toast({
                title: "Authentication Error",
                description: "You must be logged in to become a partner.",
                variant: "destructive",
            });
            return;
        }

        const vendorRef = doc(firestore, 'vendors', user.uid);
        
        try {
            const docSnap = await getDoc(vendorRef);
            if (docSnap.exists()) {
                toast({
                    title: "Already a Partner",
                    description: "Your account is already registered as a vendor.",
                });
                router.push('/vendor/dashboard');
                return;
            }

            // Create a new vendor document for the existing user
            const vendorData = {
                id: user.uid,
                name: `${user.displayName || 'My'}'s Business`,
                address: "To be updated",
                ownerId: user.uid,
                email: user.email,
                phoneNumber: user.phoneNumber || "Not provided",
                status: 'pending_approval',
                isOpen: true,
                isVerified: false,
            };
            await setDoc(vendorRef, vendorData);
            
            toast({
                title: "Registration Successful!",
                description: "Your business has been registered. Redirecting to your dashboard.",
            });

            router.push('/vendor/dashboard');

        } catch (error: any) {
             toast({
                variant: 'destructive',
                title: 'Registration Failed',
                description: error.message || 'An unexpected error occurred.',
            });
        }
    };


  return (
    <section id="partner" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Grow With Eatalyft
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            Join our thriving ecosystem of partners and unlock new opportunities for your business and career.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
            <Card className="overflow-hidden group bg-card">
                {driverImg && (
                    <Image 
                        src={driverImg.imageUrl}
                        alt={driverImg.description}
                        width={800}
                        height={400}
                        className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300"
                        data-ai-hint={driverImg.imageHint}
                    />
                )}
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Become a Driver</CardTitle>
                    <CardDescription>Earn on your own schedule. Be your own boss with the flexibility to drive when you want.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild className="group/btn">
                        <Link href="/signup/driver">
                            Sign Up to Drive <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Link>
                    </Button>
                </CardContent>
            </Card>
            <Card className="overflow-hidden group bg-card">
                {deliveryImg && (
                    <Image 
                        src={deliveryImg.imageUrl}
                        alt={deliveryImg.description}
                        width={800}
                        height={400}
                        className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300"
                        data-ai-hint={deliveryImg.imageHint}
                    />
                )}
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Join the Delivery Fleet</CardTitle>
                    <CardDescription>Deliver packages and food orders. A great way to earn with a bike or scooter.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild className="group/btn">
                        <Link href="/signup/delivery">
                            Join the Fleet <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Link>
                    </Button>
                </CardContent>
            </Card>
             <Card className="overflow-hidden group bg-card">
                {vendorImg && (
                    <Image 
                        src={vendorImg.imageUrl}
                        alt={vendorImg.description}
                        width={800}
                        height={400}
                        className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300"
                        data-ai-hint={vendorImg.imageHint}
                    />
                )}
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Become a Vendor Partner</CardTitle>
                    <CardDescription>Expand your reach and grow your business. Tap into our large user base and boost your sales and visibility.</CardDescription>
                </CardHeader>
                <CardContent>
                    {user ? (
                         <Button onClick={handleBecomePartner} className="group/btn">
                           Register Your Business <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Button>
                    ) : (
                        <Button asChild className="group/btn">
                            <Link href="/vendor/signup">
                                Register Your Business <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                            </Link>
                        </Button>
                    )}
                </CardContent>
            </Card>
        </div>
      </div>
    </section>
  );
}
    

    