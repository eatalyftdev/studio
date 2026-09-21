'use client'

import Image from 'next/image'
import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'
import { Bus, BedDouble, Wrench, Baby, Send, ShoppingBag, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'

// Map icon names to actual components (sized icons)
const iconMap: Record<string, React.ComponentType<{ size?: number | string; className?: string }>> = {
  Bus,
  BedDouble,
  Wrench,
  Baby,
  Send,
  ShoppingBag,
  Wallet,
}

const services = [
  {
    title: 'Bus booking',
    description: 'Reserve inter-city seats with trusted agencies, digital tickets, and XAF payment options.',
    iconKey: 'Bus',
  },
  {
    title: 'Hotel stays',
    description: 'Find comfortable stays and manage your booking through one clear travel flow.',
    iconKey: 'BedDouble',
  },
  {
    title: 'Handyman',
    description: 'Connect with trusted technicians for repairs, maintenance, and home services.',
    iconKey: 'Wrench',
  },
  {
    title: 'Nanny & care',
    description: 'Request dependable home-care support through a verified local network.',
    iconKey: 'Baby',
  },
  {
    title: 'Agent delivery',
    description: 'Request, assign, fulfill, and confirm deliveries without driver-style live matching.',
    iconKey: 'Send',
  },
  {
    title: 'Agent shopping',
    description: 'Ask an Agent to source essentials and coordinate fulfillment from trusted partners.',
    iconKey: 'ShoppingBag',
  },
  {
    title: 'EataPay',
    description: 'Pay securely with MTN MoMo, Orange Money, or your EataPay wallet in XAF.',
    iconKey: 'Wallet',
  },
]

const ServiceItem = ({ iconKey, title, description }) => {
  const IconComponent = iconMap[iconKey]
  const ref = useRef(null)
  const inView = useInView(ref)

  const animation = {
    initial: { y: '100%', opacity: 0 },
    animate: inView ? { y: 0, opacity: 1 } : { y: '100%', opacity: 0 },
    transition: { duration: 0.6, delay: 0.2 },
  }

  return (
    <motion.div
      ref={ref}
      {...animation}
      className="flex items-center gap-5"
    >
      <div className="p-3 bg-primary/15 rounded-full">
        <IconComponent size={25} className="text-primary" />
      </div>
      <div>
        <p className="text-white font-medium">{title}</p>
        <p className="text-muted/60 text-sm">{description}</p>
      </div>
    </motion.div>
  )
}

export default function ServicesSection() {
  return (
    <section id="services" className="py-24 md:py-32 relative z-1">
      <div className="container px-4 mx-auto">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {services.map((service, index) => (
            <ServiceItem
              key={service.title}
              iconKey={service.iconKey}
              title={service.title}
              description={service.description}
            />
          ))}
        </div>
      </div>
    </section>
  )
}