
import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Preview,
  Text,
  render,
} from "@react-email/components";
import * as React from "react";

interface EmailLayoutProps {
  preview: string;
  children: React.ReactNode;
}

const baseUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

export const EmailLayout = ({ preview, children }: EmailLayoutProps) => (
  <Html>
    <Head />
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Img
          src={`${baseUrl}/logo-color.png`} // Assuming you have a colored logo version
          width="120"
          height="auto"
          alt="Eatalyft"
          style={logo}
        />
        {children}
        <Hr style={hr} />
        <Text style={footer}>
          Eatalyft Horizon, Commercial ave, Bamenda, Cameroon
        </Text>
      </Container>
    </Body>
  </Html>
);

export const renderEmail = (preview: string, children: React.ReactNode) => {
    return render(<EmailLayout preview={preview}>{children}</EmailLayout>)
}


const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
  border: "1px solid #f0f0f0",
  borderRadius: "4px",
};

const logo = {
  margin: "0 auto",
  width: "100px"
};

const hr = {
  borderColor: "#f0f0f0",
  margin: "20px 0",
};

const footer = {
  color: "#9ca299",
  fontSize: "14px",
  marginBottom: "10px",
};
