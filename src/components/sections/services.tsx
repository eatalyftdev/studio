import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  KeyRound,
  BedDouble,
  Ticket,
  Truck,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "../ui/button";

const services = [
  { icon: Car, title: "Ride", description: "Quick and reliable rides" },
  { icon: Utensils, title: "Food", description: "Your favorite meals delivered" },
  { icon: Package, title: "Parcel", description: "Send packages anywhere" },
  { icon: Bus, title: "Bus", description: "Book inter-city bus tickets" },
  { icon: Wrench, title: "Handyman", description: "On-demand home services" },
  { icon: Sparkles, title: "Nanny/Cleaning", description: "Reliable home help" },
  { icon: KeyRound, title: "Rentals", description: "Car and bike rentals" },
  { icon: BedDouble, title: "Hotel Booking", description: "Find your perfect stay" },
  { icon: Ticket, title: "Travel Tickets", description: "Flights and train tickets" },
  { icon: Truck, title: "Logistics", description: "Supply chain solutions" },
];

export default function ServicesSection() {
  return (
    <section id="services" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Everything You Need
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            Eatalyft Horizon integrates a massive suite of services to simplify your life.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-6">
          {services.map((service) => (
            <Card
              key={service.title}
              className="group text-center transition-all duration-300 hover:shadow-lg hover:-translate-y-2 hover:bg-card"
            >
              <CardHeader className="items-center">
                <div className="bg-primary/10 p-4 rounded-full transition-colors duration-300 group-hover:bg-primary">
                  <service.icon className="h-10 w-10 text-primary transition-colors duration-300 group-hover:text-primary-foreground" />
                </div>
              </CardHeader>
              <CardContent>
                <CardTitle className="text-xl font-headline mb-2">{service.title}</CardTitle>
                <p className="text-muted-foreground mb-4">{service.description}</p>
                <Button variant="ghost" className="group-hover:text-primary">
                  Explore
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
