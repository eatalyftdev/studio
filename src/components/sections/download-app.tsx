import { Button } from "@/components/ui/button";
import { AppleLogo, GooglePlayLogo } from "@/components/icons";

export default function DownloadAppSection() {
  return (
    <section id="download" className="py-16 lg:py-24 bg-accent text-accent-foreground">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <div>
            <h2 className="text-4xl font-bold font-headline">
              Take Eatalyft Horizon With You
            </h2>
            <p className="text-lg mt-4 max-w-md">
              Download our app to access all services on the go. One tap is all it takes to unlock a world of convenience.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row justify-center md:justify-end gap-4">
            <Button
              size="lg"
              className="h-16 text-left bg-background text-foreground hover:bg-neutral-200"
            >
              <AppleLogo className="h-8 w-8 mr-3" />
              <div>
                <p className="text-xs">Download on the</p>
                <p className="text-xl font-semibold">App Store</p>
              </div>
            </Button>
            <Button
              size="lg"
              className="h-16 text-left bg-background text-foreground hover:bg-neutral-200"
            >
              <GooglePlayLogo className="h-8 w-8 mr-3" />
              <div>
                <p className="text-xs">GET IT ON</p>
                <p className="text-xl font-semibold">Google Play</p>
              </div>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
