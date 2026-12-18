package services

import java.net.{Inet4Address, InetAddress, UnknownHostException}

object PublicAddress {
  def isPublic(address: InetAddress): Boolean = {
    if (
      address.isAnyLocalAddress || address.isLoopbackAddress ||
      address.isLinkLocalAddress || address.isSiteLocalAddress ||
      address.isMulticastAddress
    ) false
    else {
      val bytes = address.getAddress.map(_ & 0xff)
      if (address.isInstanceOf[Inet4Address]) !isReservedIpv4(bytes)
      else isAllowedIpv6(bytes)
    }
  }

  private def isReservedIpv4(bytes: Array[Int]): Boolean = {
    val firstPart = bytes(0)
    val secondPart = bytes(1)
    val thirdPart = bytes(2)
    firstPart == 0 || // 0.0.0.0/8: this network
    firstPart >= 240 || // 240.0.0.0/4: reserved and limited broadcast
    (firstPart == 100 && secondPart >= 64 && secondPart <= 127) || // 100.64.0.0/10: shared
    (firstPart == 192 && secondPart == 0 && thirdPart == 0) || // 192.0.0.0/24: protocol assignments
    (firstPart == 192 && secondPart == 0 && thirdPart == 2) || // 192.0.2.0/24: documentation
    (firstPart == 192 && secondPart == 88 && thirdPart == 99) || // 192.88.99.0/24: deprecated relay
    (firstPart == 198 && (secondPart == 18 || secondPart == 19)) || // 198.18.0.0/15: benchmarking
    (firstPart == 198 && secondPart == 51 && thirdPart == 100) || // 198.51.100.0/24: documentation
    (firstPart == 203 && secondPart == 0 && thirdPart == 113) // 203.0.113.0/24: documentation
  }

  private def isAllowedIpv6(bytes: Array[Int]): Boolean = {
    (bytes(0) & 0xe0) == 0x20 && // 2000::/3: global unicast
    !(bytes(0) == 0x20 && bytes(1) == 0x01 &&
      ((bytes(2) & 0xfe) == 0 || // 2001::/23: protocol assignments
        (bytes(2) == 0x0d && bytes(3) == 0xb8))) && // 2001:db8::/32
    !(bytes(0) == 0x20 && bytes(1) == 0x02) && // 2002::/16: 6to4
    !(bytes(0) == 0x3f && bytes(1) == 0xff &&
      (bytes(2) & 0xf0) == 0) // 3fff::/20: documentation
  }

  def checked(
      host: String,
      resolve: String => Array[InetAddress]
  ): Array[InetAddress] = {
    val addresses = resolve(host)
    if (addresses.isEmpty || !addresses.forall(isPublic))
      throw new UnknownHostException("Destination is not public")
    addresses
  }
}
