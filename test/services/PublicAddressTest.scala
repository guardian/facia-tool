package services

import java.net.{InetAddress, UnknownHostException}

import org.scalatest.{FreeSpec, Matchers}

class PublicAddressTest extends FreeSpec with Matchers {
  private def ip(value: String): InetAddress = InetAddress.getByName(value)

  "Public address validation" - {
    "rejects private and special-purpose addresses" in {
      Seq(
        "0.0.0.0",
        "127.0.0.1",
        "10.1.2.3",
        "172.16.0.1",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "192.0.2.1",
        "224.0.0.1",
        "240.0.0.1",
        "::",
        "::1",
        "fc00::1",
        "fe80::1",
        "fec0::1",
        "ff02::1",
        "::ffff:127.0.0.1",
        "2001:db8::1",
        "2002:0808:0808::1",
        "3fff::1"
      ).foreach { value =>
        withClue(value) { PublicAddress.isPublic(ip(value)) should be(false) }
      }
    }

    "accepts public addresses" in {
      Seq(
        "8.8.8.8",
        "1.1.1.1",
        "100.63.255.255",
        "100.128.0.0",
        "172.15.255.255",
        "172.32.0.0",
        "2606:4700:4700::1111"
      ).foreach { value =>
        withClue(value) { PublicAddress.isPublic(ip(value)) should be(true) }
      }
    }

    "rejects empty or mixed DNS answers" in {
      Seq(Array.empty[InetAddress], Array(ip("8.8.8.8"), ip("127.0.0.1")))
        .foreach { addresses =>
          intercept[UnknownHostException] {
            PublicAddress.checked("example.com", _ => addresses)
          }
        }
    }
  }
}
