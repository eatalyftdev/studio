import { Star } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const reviews = [
  {
    name: "Sarah J.",
    handle: "@sarah_j",
    avatar: "https://i.pravatar.cc/150?u=a042581f4e29026024d",
    rating: 5,
    review: "Eatalyft is a game-changer! I use it for everything from my morning commute to late-night food cravings. So convenient!",
  },
  {
    name: "Mike T.",
    handle: "@miket",
    avatar: "https://i.pravatar.cc/150?u=a042581f4e29026704d",
    rating: 5,
    review: "The parcel service is incredibly fast and reliable. I sent a gift to my sister across the country and it arrived the next day. Highly recommend!",
  },
  {
    name: "Chen W.",
    handle: "@chenw",
    avatar: "https://i.pravatar.cc/150?u=a04258114e29026702d",
    rating: 4,
    review: "Great selection of restaurants and the discounts are a nice bonus. The app is easy to use and the drivers are always friendly.",
  },
];

export default function ReviewsSection() {
  return (
    <section id="reviews" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            What Our Users Are Saying
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            We're building more than an app; we're building a community.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {reviews.map((review) => (
            <Card key={review.name} className="flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Avatar>
                    <AvatarImage src={review.avatar} alt={review.name} />
                    <AvatarFallback>{review.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold">{review.name}</p>
                    <p className="text-sm text-muted-foreground">{review.handle}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between">
                <p className="text-muted-foreground mb-4">"{review.review}"</p>
                <div className="flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-5 w-5 ${
                        i < review.rating ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground"
                      }`}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
