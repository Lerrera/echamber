/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/foreverink.json`.
 */
export type Foreverink = {
  "address": "A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU",
  "metadata": {
    "name": "foreverink",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "A permanent public ledger of posts on Solana, as Metaplex Core assets"
  },
  "instructions": [
    {
      "name": "acceptProfileAuthority",
      "discriminator": [
        133,
        15,
        209,
        177,
        197,
        182,
        10,
        117
      ],
      "accounts": [
        {
          "name": "newAuthority",
          "signer": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "profile.creator",
                "account": "profile"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "createPost",
      "discriminator": [
        123,
        92,
        184,
        29,
        231,
        24,
        15,
        202
      ],
      "accounts": [
        {
          "name": "author",
          "docs": [
            "The current authority of the profile.",
            "This wallet pays the rent and becomes the first owner of the post."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "profile.creator",
                "account": "profile"
              }
            ]
          }
        },
        {
          "name": "post",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  115,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "profile"
              },
              {
                "kind": "account",
                "path": "profile.post_count",
                "account": "profile"
              }
            ]
          }
        },
        {
          "name": "collection",
          "writable": true
        },
        {
          "name": "coreAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  114,
                  101,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "parent",
          "docs": [
            "The post that this post answers. Leave it out for a post that is not a reply.",
            "The parent must be a post in the collection that is not a reply."
          ],
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "mplCoreProgram",
          "address": "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d"
        },
        {
          "name": "eventAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  95,
                  95,
                  101,
                  118,
                  101,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "program"
        }
      ],
      "args": [
        {
          "name": "text",
          "type": "string"
        },
        {
          "name": "image",
          "docs": [
            "The Arweave id of the metadata JSON of the post. `None` creates a post without an image.",
            "With an id, the Core `uri` is `config.uri_prefix + base64url(id)`."
          ],
          "type": {
            "option": {
              "array": [
                "u8",
                32
              ]
            }
          }
        }
      ],
      "docs": []
    },
    {
      "name": "createProfile",
      "discriminator": [
        225,
        205,
        234,
        143,
        17,
        186,
        50,
        220
      ],
      "accounts": [
        {
          "name": "wallet",
          "writable": true,
          "signer": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "wallet"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "displayName",
          "type": "string"
        },
        {
          "name": "bio",
          "type": "string"
        }
      ]
    },
    {
      "name": "initialize",
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "coreAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  114,
                  101,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "collection",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  108,
                  108,
                  101,
                  99,
                  116,
                  105,
                  111,
                  110
                ]
              }
            ]
          }
        },
        {
          "name": "thisProgram",
          "address": "A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU"
        },
        {
          "name": "programData"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "mplCoreProgram",
          "address": "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "initializeArgs"
            }
          }
        }
      ]
    },
    {
      "name": "proposeProfileAuthority",
      "discriminator": [
        161,
        177,
        40,
        209,
        124,
        110,
        64,
        24
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "profile"
          ]
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "profile.creator",
                "account": "profile"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "newAuthority",
          "type": {
            "option": "pubkey"
          }
        }
      ]
    },
    {
      "name": "transferAdmin",
      "discriminator": [
        42,
        242,
        66,
        106,
        228,
        10,
        111,
        156
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "newAdmin",
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "updateCollection",
      "docs": [
        "Changes the name, the uri, or both, of the post collection. `None` keeps the current value."
      ],
      "discriminator": [
        97,
        70,
        36,
        49,
        138,
        12,
        199,
        239
      ],
      "accounts": [
        {
          "name": "admin",
          "docs": [
            "Pays the extra rent when the collection account grows."
          ],
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "collection",
          "writable": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "coreAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  114,
                  101,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "mplCoreProgram",
          "address": "CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "uri",
          "type": {
            "option": "string"
          }
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "updateConfigArgs"
            }
          }
        }
      ]
    },
    {
      "name": "updateProfile",
      "discriminator": [
        98,
        67,
        99,
        206,
        86,
        115,
        175,
        1
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "profile"
          ]
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "profile.creator",
                "account": "profile"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "displayName",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "bio",
          "type": {
            "option": "string"
          }
        }
      ]
    },
    {
      "name": "withdrawEarnings",
      "discriminator": [
        6,
        132,
        233,
        254,
        241,
        87,
        247,
        185
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "profile"
          ]
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "profile.creator",
                "account": "profile"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": {
            "option": "u64"
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "profile",
      "discriminator": [
        184,
        101,
        165,
        188,
        95,
        63,
        127,
        188
      ]
    }
  ],
  "events": [
    {
      "name": "postCreated",
      "discriminator": [
        209,
        178,
        232,
        24,
        158,
        92,
        77,
        227
      ]
    },
    {
      "name": "profileAuthorityChanged",
      "discriminator": [
        215,
        195,
        251,
        148,
        3,
        119,
        223,
        176
      ]
    },
    {
      "name": "profileCreated",
      "discriminator": [
        134,
        233,
        199,
        153,
        77,
        206,
        128,
        94
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "Signer is not allowed to perform this action"
    },
    {
      "code": 6001,
      "name": "invalidRoyalty",
      "msg": "Royalty basis points are out of range"
    },
    {
      "code": 6002,
      "name": "invalidMaxPostLen",
      "msg": "Max post length is out of range"
    },
    {
      "code": 6003,
      "name": "uriPrefixTooLong",
      "msg": "URI prefix is too long"
    },
    {
      "code": 6004,
      "name": "invalidCollectionMetadata",
      "msg": "Collection name or URI is too long"
    },
    {
      "code": 6005,
      "name": "emptyPost",
      "msg": "Post text is empty"
    },
    {
      "code": 6006,
      "name": "postTooLong",
      "msg": "Post text is too long"
    },
    {
      "code": 6007,
      "name": "displayNameTooLong",
      "msg": "Display name is too long"
    },
    {
      "code": 6008,
      "name": "bioTooLong",
      "msg": "Bio is too long"
    },
    {
      "code": 6009,
      "name": "invalidParent",
      "msg": "Parent is not a post in this collection"
    },
    {
      "code": 6010,
      "name": "noPendingAuthority",
      "msg": "Signer is not the pending authority"
    },
    {
      "code": 6011,
      "name": "nothingToWithdraw",
      "msg": "Nothing to withdraw"
    },
    {
      "code": 6012,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6013,
      "name": "noUriPrefix",
      "msg": "Post images are off: the URI prefix is empty"
    },
    {
      "code": 6014,
      "name": "replyToReply",
      "msg": "Parent is a reply: replies cannot have replies"
    }
  ],
  "types": [
    {
      "name": "config",
      "docs": [
        "Global settings.",
        "`create_post` only reads this account. Thus, it does not write-lock the config."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "collection",
            "docs": [
              "The Core collection that contains all posts. Its address is PDA([\"collection\"])."
            ],
            "type": "pubkey"
          },
          {
            "name": "royaltyBps",
            "docs": [
              "The resale royalty. The program writes this value into the Royalties plugin of each new post."
            ],
            "type": "u16"
          },
          {
            "name": "maxPostLen",
            "type": "u16"
          },
          {
            "name": "uriPrefix",
            "docs": [
              "The start of the Core `uri` of a post with an image, for example \"https://ardrive.net/\".",
              "The `uri` of such a post is `uri_prefix + base64url(image)`. An empty prefix turns post images off."
            ],
            "type": "string"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "coreAuthorityBump",
            "type": "u8"
          },
          {
            "name": "collectionBump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "docs": [
              "Space for future fields, for example the settings of paid likes.",
              "New fields can use this space without a migration."
            ],
            "type": {
              "array": [
                "u8",
                64
              ]
            }
          }
        ]
      }
    },
    {
      "name": "initializeArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "royaltyBps",
            "type": "u16"
          },
          {
            "name": "maxPostLen",
            "type": "u16"
          },
          {
            "name": "uriPrefix",
            "type": "string",
            "docs": [
              "The start of the Core `uri` of a post with an image, for example \"https://ardrive.net/\".",
              "The `uri` of such a post is `uri_prefix + base64url(image)`. An empty prefix turns post images off."
            ]
          },
          {
            "name": "collectionName",
            "type": "string"
          },
          {
            "name": "collectionUri",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "postCreated",
      "docs": [
        "The program emits this event with `emit_cpi!`.",
        "Indexers read the event from the instruction data, because the RPC can truncate logs."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "post",
            "type": "pubkey"
          },
          {
            "name": "authorProfile",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u64"
          },
          {
            "name": "parent",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "createdAt",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "profile",
      "docs": [
        "The identity of an author and the account that keeps the earnings of the author.",
        "Its address is PDA([\"profile\", creator]).",
        "",
        "The current authority can move the profile to a different wallet.",
        "After a change of wallet, the profile, the authorship of all posts, and the earnings stay the same.",
        "The resale royalties go to this account. Only the current authority can withdraw them."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "docs": [
              "The wallet that created the profile. This value is part of the seeds. It never changes."
            ],
            "type": "pubkey"
          },
          {
            "name": "authority",
            "docs": [
              "The wallet that controls the profile now.",
              "This field is at a fixed offset of 40 bytes, after the 8-byte discriminator and `creator`.",
              "Thus, clients can use a memcmp filter to find the profile of a wallet."
            ],
            "type": "pubkey"
          },
          {
            "name": "pendingAuthority",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "displayName",
            "type": "string"
          },
          {
            "name": "bio",
            "type": "string"
          },
          {
            "name": "postCount",
            "docs": [
              "The number of posts that this profile created. It is also the index of the next post."
            ],
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "profileAuthorityChanged",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "profile",
            "type": "pubkey"
          },
          {
            "name": "oldAuthority",
            "type": "pubkey"
          },
          {
            "name": "newAuthority",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "profileCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "profile",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "updateConfigArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "royaltyBps",
            "docs": [
              "The new value applies only to posts that users create after this change.",
              "Older posts keep their royalty."
            ],
            "type": {
              "option": "u16"
            }
          },
          {
            "name": "maxPostLen",
            "type": {
              "option": "u16"
            }
          },
          {
            "name": "uriPrefix",
            "type": {
              "option": "string"
            },
            "docs": [
              "The start of the Core `uri` of a post with an image, for example \"https://ardrive.net/\".",
              "The `uri` of such a post is `uri_prefix + base64url(image)`. An empty prefix turns post images off."
            ]
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "collectionSeed",
      "type": "bytes",
      "value": "[99, 111, 108, 108, 101, 99, 116, 105, 111, 110]"
    },
    {
      "name": "configSeed",
      "type": "bytes",
      "value": "[99, 111, 110, 102, 105, 103]"
    },
    {
      "name": "coreAuthoritySeed",
      "docs": [
        "The PDA for the update authority of the Core collection.",
        "It signs each mint into the collection."
      ],
      "type": "bytes",
      "value": "[99, 111, 114, 101, 95, 97, 117, 116, 104, 111, 114, 105, 116, 121]"
    },
    {
      "name": "maxPostLen",
      "docs": [
        "The maximum value of `Config.max_post_len`, in bytes of UTF-8.",
        "With this value, a `create_post` transaction stays below the limit of 1232 bytes.",
        "The transaction also has space for compute-budget instructions and a parent post."
      ],
      "type": "u16",
      "value": "500"
    },
    {
      "name": "maxRoyaltyBps",
      "docs": [
        "The maximum resale royalty for the author of a post."
      ],
      "type": "u16",
      "value": "1000"
    },
    {
      "name": "postSeed",
      "docs": [
        "The address of a post is PDA([\"post\", profile, post_index as u64 LE])."
      ],
      "type": "bytes",
      "value": "[112, 111, 115, 116]"
    },
    {
      "name": "profileSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 102, 105, 108, 101]"
    }
  ]
};
