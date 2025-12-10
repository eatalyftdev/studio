import Image from "next/image";
import { Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Badge } from "@/components/ui/badge";
import { PlaceHolderImages } from "@/lib/placeholder-images";

const restaurants = [
  { id: "restaurant-1", name: "The Gourmet Spot", rating: 4.8, discount: "20% OFF" },
  { id: "restaurant-2", name: "Vegan's Delight", rating: 4.9, discount: "15% OFF" },
  { id: "restaurant-3", name: "Pizza Palace", rating: 4.6, discount: "Buy 1 Get 1" },
  { id: "restaurant-4", name: "Noodle House", rating: 4.7, discount: "Free Delivery" },
  { id: "restaurant-5", name: "Sushi Central", rating: 4.9, discount: "30% OFF" },
  { id: "restaurant-6", name: "Taco Fiesta", rating: 4.5, discount: "10% OFF" },
];

export default function RestaurantsSection() {
  return (
    <section id="restaurants" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Top Restaurants Near You
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            Discover culinary excellence from top-rated restaurants within a 10km radius.
          </p>
        </div>
        <Carousel
          opts={{
            align: "start",
            loop: true,
          }}
          className="w-full"
        >
          <CarouselContent>
            {restaurants.map((restaurant) => {
              const image = PlaceHolderImages.find((img) => img.id === restaurant.id);
              return (
                <CarouselItem key={restaurant.id} className="md:basis-1/2 lg:basis-1/3">
                  <div className="p-1">
                    <Card className="overflow-hidden group">
                      <CardContent className="p-0">
                        <div className="relative">
                          {image && (
                            <Image
                              src={image.imageUrl}
                              alt={image.description}
                              width={600}
                              height={400}
                              className="object-cover w-full h-56 transition-transform duration-300 group-hover:scale-105"
                              data-ai-hint={image.imageHint}
                            />
                          )}
                           {restaurant.discount && (
                            <Badge
                              variant="destructive"
                              className="absolute top-3 right-3 text-sm"
                            >
                              {restaurant.discount}
                            </Badge>
                          )}
                        </div>
                        <div className="p-4">
                          <h3 className="text-xl font-bold font-headline">
                            {restaurant.name}
                          </h3>
                          <div className="flex items-center gap-2 mt-2">
                            <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
                            <span className="font-semibold">{restaurant.rating}</span>
                            <span className="text-sm text-muted-foreground">(500+ ratings)</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>
          <CarouselPrevious className="ml-12" />
          <CarouselNext className="mr-12" />
        </Carousel>
      </div>
    </section>
  );
}
