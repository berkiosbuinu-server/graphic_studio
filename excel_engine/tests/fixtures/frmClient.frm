VERSION 5.00
Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} frmClient 
   Caption         =   "Nouveau client"
   ClientHeight    =   3000
   ClientWidth     =   4500
   Begin MSForms.Frame fraIdentite 
      Caption         =   "Identité"
      Height          =   100
      Left            =   6
      Top             =   6
      Width           =   200
      Begin MSForms.TextBox txtNom 
         Height          =   18
         Left            =   60
         Top             =   18
         Width           =   120
      End
   End
   Begin MSForms.CommandButton btnEnregistrer 
      Caption         =   "Enregistrer"
      Height          =   24
      Left            =   6
      Top             =   130
      Width           =   90
   End
End
Attribute VB_Name = "frmClient"
Private Sub btnEnregistrer_Click()
    Sheets("Clients").Cells(2, 1).Value = txtNom.Value
    Unload Me
End Sub
