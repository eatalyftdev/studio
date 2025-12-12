
import {
  Heading,
  Button,
  Text,
} from "@react-email/components";
import * as React from "react";
import { EmailLayout } from "./layout";

interface WelcomeEmailProps {
  name: string;
}

const baseUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

export const WelcomeEmail = ({ name = "Valued Customer" }: WelcomeEmailProps) => (
  <EmailLayout preview="Welcome to the Eatalyft Ecosystem!">
    <Heading style={h1}>Welcome to Eatalyft, {name}!</Heading>
    <Text style={text}>
      Thank you for joining the Eatalyft ecosystem. We're excited to have you on board. 
      Whether you need a ride, a meal, a package delivered, or a professional service, it's all just a tap away.
    </Text>
    <Text style={text}>
      Explore all the possibilities now. Your city is waiting for you.
    </Text>
    <Button style={button} href={`${baseUrl}/dashboard`}>
      Go to Dashboard
    </Button>
  </EmailLayout>
);

export default WelcomeEmail;

const h1 = {
  color: "#333",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif",
  fontSize: "24px",
  fontWeight: "bold",
  margin: "40px 0",
  padding: "0",
  textAlign: "center" as const,
};

const text = {
  color: "#333",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif",
  fontSize: "16px",
  lineHeight: "24px",
  padding: "0 20px",
  textAlign: "center" as const,
};

const button = {
  backgroundColor: "#f20d0d",
  borderRadius: "5px",
  color: "#fff",
  fontSize: "16px",
  fontWeight: "bold",
  textDecoration: "none",
  textAlign: "center" as const,
  display: "block",
  width: "200px",
  padding: "12px",
  margin: "20px auto",
};
