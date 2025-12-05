export default function Contact() {
  return (
    <div className="container py-16 space-y-8">
      <h1 className="text-3xl md:text-4xl font-bold">Contact Us</h1>
      <p className="text-lg max-w-3xl">
        We’d love to hear from you! Whether you have questions about our platform, need
        assistance with your account, or want to share feedback, please don’t hesitate to
        get in touch.
      </p>
      <div className="bg-gray-50 dark:bg-zinc-800 border rounded-lg p-6 max-w-md">
        <h2 className="text-xl font-semibold mb-3">Our Address</h2>
        <p>ProSangam</p>
        <p>Near GD Goenka School</p>
        <p>Sheeshambara, Dehradun 248197</p>
        <p>Uttarakhand, India</p>
      </div>
      <p className="text-lg">
        You can also send us an email at <a href="mailto:info@prosangam.com" className="text-brand underline">info@prosangam.com</a> and we’ll get back to you as soon as possible.
      </p>
    </div>
  );
}